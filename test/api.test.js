import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

// Integration tests: real HTTP requests against the real app,
// on a separate database so dev.db is never touched.
process.env.DATABASE_URL = "file:./test.db";
rmSync("test.db", { force: true });
execSync("npx prisma migrate deploy", { stdio: "ignore" });

// Imported only now, so that db.js sees the test database address.
const { app } = await import("../src/app.js");
const { prisma } = await import("../src/db.js");

let server;
let base;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://localhost:${server.address().port}/api`;
});

after(async () => {
  server.close();
  await prisma.$disconnect();
});

async function send(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, text, body: text ? JSON.parse(text) : null };
}

async function newStory(title) {
  return (await send("POST", "/stories", { title })).body;
}

async function newScene(storyId, title, isEnding = false) {
  return (await send("POST", `/stories/${storyId}/scenes`, { title, isEnding })).body;
}

async function newChoice(fromId, toId, label = "Go") {
  return (await send("POST", `/scenes/${fromId}/choices`, { label, toSceneId: toId })).body;
}

test("GET /api/stories answers JSON", async () => {
  const res = await fetch(base + "/stories");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /application\/json/);
  const body = await res.json();
  assert.ok(Array.isArray(body.stories));
});

test("creating a story answers 201, and 400 without a title", async () => {
  const ok = await send("POST", "/stories", { title: "A story" });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.title, "A story");
  assert.equal(ok.body.published, false);

  const bad = await send("POST", "/stories", { title: "   " });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error, "title is required");
});

test("a missing story is 404, an id that is not a number is 400", async () => {
  assert.equal((await send("GET", "/stories/999999")).status, 404);
  assert.equal((await send("PATCH", "/stories/999999", { title: "x" })).status, 404);
  assert.equal((await send("GET", "/stories/abc")).status, 400);
  assert.equal((await send("GET", "/nothing-here")).status, 404);
});

test("DELETE answers 204 with an empty body", async () => {
  const story = await newStory("To delete");
  const res = await send("DELETE", `/stories/${story.id}`);
  assert.equal(res.status, 204);
  assert.equal(res.text, "");
  assert.equal((await send("GET", `/stories/${story.id}`)).status, 404);
});

test("perPage has an upper bound", async () => {
  const res = await send("GET", "/stories?perPage=100000");
  assert.equal(res.status, 200);
  assert.equal(res.body.perPage, 50);
});

test("two scenes of one story cannot share a title (P2002 -> 409)", async () => {
  const story = await newStory("Duplicates");
  await newScene(story.id, "Hall");
  const res = await send("POST", `/stories/${story.id}/scenes`, { title: "Hall" });
  assert.equal(res.status, 409);
});

test("rule 1: a choice cannot target a scene of another story (400)", async () => {
  const mine = await newStory("Mine");
  const other = await newStory("Someone else's");
  const from = await newScene(mine.id, "My scene");
  const foreign = await newScene(other.id, "Their scene");

  const res = await send("POST", `/scenes/${from.id}/choices`, {
    label: "Sneak out",
    toSceneId: foreign.id,
  });
  assert.equal(res.status, 400);

  const scene = await send("GET", `/scenes/${from.id}`);
  assert.equal(scene.body.choicesFrom.length, 0);
});

test("rule 3: a broken story is refused with details, then published once fixed", async () => {
  const story = await newStory("Broken");
  const start = await newScene(story.id, "Start");
  const cellar = await newScene(story.id, "The cellar");
  const attic = await newScene(story.id, "The attic", true);
  await newChoice(start.id, cellar.id);

  // No start scene yet.
  const first = await send("POST", `/stories/${story.id}/publish`);
  assert.equal(first.status, 409);
  assert.equal(first.body.details.missingStart, true);

  // Start set: the attic is unreachable and the cellar is a dead end.
  await send("PATCH", `/stories/${story.id}`, { startSceneId: start.id });
  const second = await send("POST", `/stories/${story.id}/publish`);
  assert.equal(second.status, 409);
  assert.equal(second.body.error, "this story cannot be published");
  assert.deepEqual(second.body.details.unreachable, [{ id: attic.id, title: "The attic" }]);
  assert.deepEqual(second.body.details.deadEnds, [{ id: cellar.id, title: "The cellar" }]);
  assert.equal((await send("GET", `/stories/${story.id}`)).body.published, false);

  // One more choice fixes both problems.
  await newChoice(cellar.id, attic.id);
  const third = await send("POST", `/stories/${story.id}/publish`);
  assert.equal(third.status, 200);
  assert.equal(third.body.published, true);
});

test("rule 2: an illegal move is refused (409) and the playthrough does not move", async () => {
  const story = await newStory("Playable");
  const start = await newScene(story.id, "Start");
  const middle = await newScene(story.id, "Middle");
  const end = await newScene(story.id, "End", true);
  const first = await newChoice(start.id, middle.id, "Go on");
  const last = await newChoice(middle.id, end.id, "Finish");
  await send("PATCH", `/stories/${story.id}`, { startSceneId: start.id });
  await send("POST", `/stories/${story.id}/publish`);

  // A choice from a completely different story.
  const other = await newStory("Other");
  const a = await newScene(other.id, "A");
  const b = await newScene(other.id, "B", true);
  const foreign = await newChoice(a.id, b.id);

  const play = await send("POST", "/plays", { storyId: story.id });
  assert.equal(play.status, 201);
  assert.equal(play.body.scene.id, start.id);
  const url = `/plays/${play.body.id}`;

  // Jumping to the ending: this choice leaves "Middle", not "Start".
  const jump = await send("POST", `${url}/choices`, { choiceId: last.id });
  assert.equal(jump.status, 409);
  assert.equal((await send("GET", url)).body.scene.id, start.id);

  // A choice of another story.
  const cheat = await send("POST", `${url}/choices`, { choiceId: foreign.id });
  assert.equal(cheat.status, 409);
  assert.equal((await send("GET", url)).body.scene.id, start.id);

  // The legal moves work, all the way to the ending.
  const move = await send("POST", `${url}/choices`, { choiceId: first.id });
  assert.equal(move.status, 200);
  assert.equal(move.body.scene.id, middle.id);

  const finish = await send("POST", `${url}/choices`, { choiceId: last.id });
  assert.equal(finish.status, 200);
  assert.equal(finish.body.scene.isEnding, true);
  assert.deepEqual(finish.body.choices, []);
});

test("editing the scenes of a published story sends it back to draft", async () => {
  const story = await newStory("Edited after publishing");
  const start = await newScene(story.id, "Start");
  const end = await newScene(story.id, "End", true);
  const choice = await newChoice(start.id, end.id);
  await send("PATCH", `/stories/${story.id}`, { startSceneId: start.id });
  assert.equal((await send("POST", `/stories/${story.id}/publish`)).status, 200);

  // Without its only choice the story would be broken, and still playable.
  await send("DELETE", `/choices/${choice.id}`);
  assert.equal((await send("GET", `/stories/${story.id}`)).body.published, false);
  assert.equal((await send("POST", "/plays", { storyId: story.id })).status, 409);
});

test("a story that is not published cannot be played (409)", async () => {
  const story = await newStory("Draft");
  const res = await send("POST", "/plays", { storyId: story.id });
  assert.equal(res.status, 409);
});

test("a scene that other scenes lead to cannot be deleted (409)", async () => {
  const story = await newStory("Linked");
  const from = await newScene(story.id, "From");
  const target = await newScene(story.id, "Target", true);
  const choice = await newChoice(from.id, target.id, "Enter");

  const refused = await send("DELETE", `/scenes/${target.id}`);
  assert.equal(refused.status, 409);
  assert.equal(refused.body.details.incomingChoices[0].id, choice.id);

  await send("DELETE", `/choices/${choice.id}`);
  assert.equal((await send("DELETE", `/scenes/${target.id}`)).status, 204);
});
test("a choice can be edited, but not pointed at another story", async () => {
  const story = await newStory("Editing choices");
  const from = await newScene(story.id, "From");
  const to = await newScene(story.id, "To", true);
  const choice = await newChoice(from.id, to.id, "Old text");

  const renamed = await send("PATCH", `/choices/${choice.id}`, { label: "New text" });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.label, "New text");

  const other = await newStory("Another story");
  const foreign = await newScene(other.id, "Elsewhere");
  const moved = await send("PATCH", `/choices/${choice.id}`, { toSceneId: foreign.id });
  assert.equal(moved.status, 400);
});