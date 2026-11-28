import { Router } from "express";
import { prisma } from "../db.js";
import { HttpError } from "../errors.js";
import { toId } from "../validate.js";

export const plays = Router();

// What the player is allowed to see: the current scene and its choices.
// The targets of the choices are deliberately left out.
async function currentState(id) {
  const play = await prisma.playthrough.findUniqueOrThrow({
    where: { id },
    include: {
      story: { select: { id: true, title: true } },
      currentScene: {
        include: {
          choicesFrom: { orderBy: { id: "asc" }, select: { id: true, label: true } },
        },
      },
    },
  });

  const scene = play.currentScene;
  return {
    id: play.id,
    story: play.story,
    scene: {
      id: scene.id,
      title: scene.title,
      body: scene.body,
      isEnding: scene.isEnding,
    },
    choices: scene.choicesFrom,
  };
}

plays.post("/", async (req, res) => {
  const storyId = toId((req.body ?? {}).storyId, "storyId");

  const story = await prisma.story.findUniqueOrThrow({ where: { id: storyId } });
  if (!story.published || story.startSceneId === null) {
    throw new HttpError(409, "this story is not published yet");
  }

  const play = await prisma.playthrough.create({
    data: { storyId, currentSceneId: story.startSceneId },
  });
  res.status(201).json(await currentState(play.id));
});

plays.get("/:id", async (req, res) => {
  const id = toId(req.params.id);
  res.json(await currentState(id));
});

// Rule 2: a move must be legal.
// The current scene is read from the database, never from the request.
plays.post("/:id/choices", async (req, res) => {
  const id = toId(req.params.id);
  const choiceId = toId((req.body ?? {}).choiceId, "choiceId");

  const play = await prisma.playthrough.findUniqueOrThrow({ where: { id } });
  const choice = await prisma.choice.findUnique({ where: { id: choiceId } });

  // A scene belongs to one story, so this single test also refuses
  // a choice taken from another story.
  if (!choice || choice.fromSceneId !== play.currentSceneId) {
    throw new HttpError(409, "this choice does not leave the current scene");
  }

  await prisma.playthrough.update({
    where: { id },
    data: { currentSceneId: choice.toSceneId },
  });
  res.json(await currentState(id));
});
