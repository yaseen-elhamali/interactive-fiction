// Rule 3: can this story be published?
//
// scenes:  [{ id, title, isEnding }]
// choices: [{ fromSceneId, toSceneId }]
//
// Returns null when the graph is fine, otherwise the list of problems.
export function checkGraph(startSceneId, scenes, choices) {
  // For each scene, the scenes its choices lead to.
  const targets = new Map();
  for (const scene of scenes) {
    targets.set(scene.id, []);
  }
  for (const choice of choices) {
    targets.get(choice.fromSceneId).push(choice.toSceneId);
  }

  const missingStart = !targets.has(startSceneId);

  // Walk the graph from the start. `reached` also stops us looping forever
  // when the story has a cycle.
  const reached = new Set();
  if (!missingStart) {
    const toVisit = [startSceneId];
    reached.add(startSceneId);
    while (toVisit.length > 0) {
      const id = toVisit.pop();
      for (const next of targets.get(id)) {
        if (!reached.has(next)) {
          reached.add(next);
          toVisit.push(next);
        }
      }
    }
  }

  const short = (scene) => ({ id: scene.id, title: scene.title });

  const unreachable = missingStart
    ? []
    : scenes.filter((scene) => !reached.has(scene.id)).map(short);

  const deadEnds = scenes
    .filter((scene) => !scene.isEnding && targets.get(scene.id).length === 0)
    .map(short);

  if (!missingStart && unreachable.length === 0 && deadEnds.length === 0) {
    return null;
  }
  return { missingStart, unreachable, deadEnds };
}
