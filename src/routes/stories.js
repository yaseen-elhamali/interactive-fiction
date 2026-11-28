import { Router } from "express";
import { prisma } from "../db.js";
import { HttpError } from "../errors.js";
import { toId, requiredText, optionalText, optionalBoolean } from "../validate.js";
import { checkGraph } from "../graph.js";
import { backToDraft } from "../draft.js";

export const stories = Router();

const MAX_PER_PAGE = 50;

// GET /api/stories?published=true&q=cellar&page=1&perPage=10
stories.get("/", async (req, res) => {
  const page = req.query.page === undefined ? 1 : toId(req.query.page, "page");
  const asked = req.query.perPage === undefined ? 10 : toId(req.query.perPage, "perPage");
  const perPage = Math.min(asked, MAX_PER_PAGE);

  const where = {};
  if (req.query.published === "true") where.published = true;
  else if (req.query.published === "false") where.published = false;
  else if (req.query.published !== undefined) {
    throw new HttpError(400, "published must be true or false");
  }
  if (typeof req.query.q === "string" && req.query.q.trim() !== "") {
    where.title = { contains: req.query.q.trim() };
  }

  const [total, list] = await Promise.all([
    prisma.story.count({ where }),
    prisma.story.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      include: { _count: { select: { scenes: true } } },
    }),
  ]);

  res.json({ stories: list, page, perPage, total });
});

stories.post("/", async (req, res) => {
  const body = req.body ?? {};
  const story = await prisma.story.create({
    data: {
      title: requiredText(body.title, "title", 100),
      summary: optionalText(body.summary, "summary", 500),
    },
  });
  res.status(201).json(story);
});

stories.get("/:id", async (req, res) => {
  const id = toId(req.params.id);
  const story = await prisma.story.findUniqueOrThrow({
    where: { id },
    include: {
      scenes: {
        orderBy: { id: "asc" },
        include: { _count: { select: { choicesFrom: true } } },
      },
    },
  });
  res.json(story);
});

stories.patch("/:id", async (req, res) => {
  const id = toId(req.params.id);
  const body = req.body ?? {};

  const data = {};
  if (body.title !== undefined) data.title = requiredText(body.title, "title", 100);
  data.summary = optionalText(body.summary, "summary", 500);

  if (body.startSceneId !== undefined) {
    if (body.startSceneId === null) {
      data.startSceneId = null;
    } else {
      const sceneId = toId(body.startSceneId, "startSceneId");
      const scene = await prisma.scene.findUnique({ where: { id: sceneId } });
      if (!scene || scene.storyId !== id) {
        throw new HttpError(400, "the start scene must belong to this story");
      }
      data.startSceneId = sceneId;
    }
    // Changing the start changes the graph: see draft.js.
    data.published = false;
  }

  const story = await prisma.story.update({ where: { id }, data });
  res.json(story);
});

// Rule 3: a story cannot be published broken.
stories.post("/:id/publish", async (req, res) => {
  const id = toId(req.params.id);
  const story = await prisma.story.findUniqueOrThrow({
    where: { id },
    include: {
      scenes: { orderBy: { id: "asc" }, include: { choicesFrom: true } },
    },
  });

  const choices = story.scenes.flatMap((scene) => scene.choicesFrom);
  const problems = checkGraph(story.startSceneId, story.scenes, choices);
  if (problems) {
    throw new HttpError(409, "this story cannot be published", problems);
  }

  const published = await prisma.story.update({
    where: { id },
    data: { published: true },
  });
  res.json(published);
});

stories.delete("/:id", async (req, res) => {
  const id = toId(req.params.id);
  await prisma.story.delete({ where: { id } });
  res.status(204).end();
});

stories.get("/:id/scenes", async (req, res) => {
  const id = toId(req.params.id);
  await prisma.story.findUniqueOrThrow({ where: { id } });
  const scenes = await prisma.scene.findMany({
    where: { storyId: id },
    orderBy: { id: "asc" },
  });
  res.json(scenes);
});

stories.post("/:id/scenes", async (req, res) => {
  const id = toId(req.params.id);
  const body = req.body ?? {};
  await prisma.story.findUniqueOrThrow({ where: { id } });

  const scene = await prisma.scene.create({
    data: {
      storyId: id,
      title: requiredText(body.title, "title", 100),
      body: optionalText(body.body, "body", 5000),
      isEnding: optionalBoolean(body.isEnding, "isEnding"),
    },
  });
  await backToDraft(id);
  res.status(201).json(scene);
});
