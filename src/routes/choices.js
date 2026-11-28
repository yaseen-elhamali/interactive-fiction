import { Router } from "express";
import { prisma } from "../db.js";
import { HttpError } from "../errors.js";
import { toId, requiredText } from "../validate.js";
import { backToDraft } from "../draft.js";

export const choices = Router();

// Rule 1: a choice may only point at a scene of the same story.
// The schema cannot express this, so every write goes through here.
export async function checkTarget(storyId, toSceneId) {
  const target = await prisma.scene.findUnique({ where: { id: toSceneId } });
  if (!target || target.storyId !== storyId) {
    throw new HttpError(400, "the target scene must belong to the same story");
  }
}

choices.patch("/:id", async (req, res) => {
  const id = toId(req.params.id);
  const body = req.body ?? {};

  // The story is not in the request: it is found through the choice itself.
  const choice = await prisma.choice.findUniqueOrThrow({
    where: { id },
    include: { fromScene: true },
  });
  const storyId = choice.fromScene.storyId;

  const data = {};
  if (body.label !== undefined) data.label = requiredText(body.label, "label", 200);
  if (body.toSceneId !== undefined) {
    data.toSceneId = toId(body.toSceneId, "toSceneId");
    await checkTarget(storyId, data.toSceneId);
  }

  const updated = await prisma.choice.update({ where: { id }, data });
  await backToDraft(storyId);
  res.json(updated);
});

choices.delete("/:id", async (req, res) => {
  const id = toId(req.params.id);
  const choice = await prisma.choice.delete({
    where: { id },
    include: { fromScene: true },
  });
  await backToDraft(choice.fromScene.storyId);
  res.status(204).end();
});
