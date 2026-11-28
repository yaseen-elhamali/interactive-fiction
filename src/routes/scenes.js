import { Router } from "express";
import { prisma } from "../db.js";
import { HttpError } from "../errors.js";
import { toId, requiredText, optionalText, optionalBoolean } from "../validate.js";
import { checkTarget } from "./choices.js";
import { backToDraft } from "../draft.js";

export const scenes = Router();

scenes.get("/:id", async (req, res) => {
  const id = toId(req.params.id);
  const scene = await prisma.scene.findUniqueOrThrow({
    where: { id },
    include: {
      story: { select: { id: true, title: true, startSceneId: true } },
      choicesFrom: {
        orderBy: { id: "asc" },
        include: { toScene: { select: { id: true, title: true } } },
      },
    },
  });
  res.json(scene);
});

scenes.patch("/:id", async (req, res) => {
  const id = toId(req.params.id);
  const body = req.body ?? {};

  const data = {};
  if (body.title !== undefined) data.title = requiredText(body.title, "title", 100);
  data.body = optionalText(body.body, "body", 5000);
  data.isEnding = optionalBoolean(body.isEnding, "isEnding");

  const scene = await prisma.scene.update({ where: { id }, data });
  await backToDraft(scene.storyId);
  res.json(scene);
});

// A scene that other scenes lead to is not deleted silently:
// the author has to remove or retarget those choices first.
scenes.delete("/:id", async (req, res) => {
  const id = toId(req.params.id);

  const incoming = await prisma.choice.findMany({
    where: { toSceneId: id, fromSceneId: { not: id } },
    select: {
      id: true,
      label: true,
      fromScene: { select: { id: true, title: true } },
    },
  });
  if (incoming.length > 0) {
    throw new HttpError(409, "other scenes have choices leading to this scene", {
      incomingChoices: incoming,
    });
  }

  const scene = await prisma.scene.delete({ where: { id } });
  await backToDraft(scene.storyId);
  res.status(204).end();
});

scenes.post("/:id/choices", async (req, res) => {
  const id = toId(req.params.id);
  const body = req.body ?? {};

  const label = requiredText(body.label, "label", 200);
  const toSceneId = toId(body.toSceneId, "toSceneId");

  const from = await prisma.scene.findUniqueOrThrow({ where: { id } });
  await checkTarget(from.storyId, toSceneId);

  const choice = await prisma.choice.create({
    data: { label, fromSceneId: id, toSceneId },
  });
  await backToDraft(from.storyId);
  res.status(201).json(choice);
});
