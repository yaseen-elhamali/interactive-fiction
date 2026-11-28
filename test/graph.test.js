import { test } from "node:test";
import assert from "node:assert/strict";
import { checkGraph } from "../src/graph.js";

// Unit tests: checkGraph is a pure function, no server and no database.

const scene = (id, isEnding = false) => ({ id, title: `Scene ${id}`, isEnding });
const choice = (fromSceneId, toSceneId) => ({ fromSceneId, toSceneId });

test("a complete story has no problem", () => {
  const scenes = [scene(1), scene(2), scene(3, true)];
  const choices = [choice(1, 2), choice(2, 3)];
  assert.equal(checkGraph(1, scenes, choices), null);
});

test("a story without a start scene is refused", () => {
  const problems = checkGraph(null, [scene(1, true)], []);
  assert.equal(problems.missingStart, true);
});

test("a scene nobody can reach is reported", () => {
  const scenes = [scene(1), scene(2, true), scene(3, true)];
  const choices = [choice(1, 2)];
  const problems = checkGraph(1, scenes, choices);
  assert.deepEqual(problems.unreachable, [{ id: 3, title: "Scene 3" }]);
  assert.deepEqual(problems.deadEnds, []);
});

test("a scene with no choice that is not an ending is a dead end", () => {
  const scenes = [scene(1), scene(2)];
  const choices = [choice(1, 2)];
  const problems = checkGraph(1, scenes, choices);
  assert.deepEqual(problems.deadEnds, [{ id: 2, title: "Scene 2" }]);
  assert.deepEqual(problems.unreachable, []);
});

test("a loop in the story does not hang the walk", () => {
  const scenes = [scene(1), scene(2), scene(3, true)];
  const choices = [choice(1, 2), choice(2, 1), choice(2, 3)];
  assert.equal(checkGraph(1, scenes, choices), null);
});
