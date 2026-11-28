import { api, setStatus, el, link } from "./api.js";

// The id is in the address: story.html?id=3
const id = new URLSearchParams(location.search).get("id");

const status = document.querySelector("#status");
const editor = document.querySelector("#editor");
const heading = document.querySelector("#heading");
const storyForm = document.querySelector("#story-form");
const storyStatus = document.querySelector("#story-status");
const sceneList = document.querySelector("#scenes");
const scenesStatus = document.querySelector("#scenes-status");
const sceneForm = document.querySelector("#scene-form");
const state = document.querySelector("#state");
const publishButton = document.querySelector("#publish");
const publishStatus = document.querySelector("#publish-status");
const problems = document.querySelector("#problems");
const deleteButton = document.querySelector("#delete");
const deleteStatus = document.querySelector("#delete-status");

async function load() {
  setStatus(status, "Loading the story…", "loading");
  try {
    const story = await api(`/stories/${id}`);
    render(story);
    editor.hidden = false;
    setStatus(status, "");
  } catch (error) {
    editor.hidden = true;
    setStatus(status, "Could not load this story: " + error.message, "error");
  }
}

function render(story) {
  heading.textContent = story.title;
  storyForm.elements.title.value = story.title;
  storyForm.elements.summary.value = story.summary;
  state.textContent = story.published
    ? "This story is published: it can be played."
    : "This story is a draft: it cannot be played yet.";

  // The start scene is chosen among the scenes of this story.
  const options = [new Option("(none)", "")];
  for (const scene of story.scenes) {
    options.push(new Option(scene.title, scene.id));
  }
  storyForm.elements.start.replaceChildren(...options);
  storyForm.elements.start.value = story.startSceneId ?? "";

  const items = story.scenes.map((scene) => {
    const li = el("li");
    li.append(link(`scene.html?id=${scene.id}`, scene.title));
    if (scene.id === story.startSceneId) li.append(" ", el("span", "start", "badge blue"));
    if (scene.isEnding) li.append(" ", el("span", "ending", "badge purple"));
    const count = scene._count.choicesFrom;
    li.append(" ", el("span", `${count} choice${count === 1 ? "" : "s"}`, "muted"));
    return li;
  });
  sceneList.replaceChildren(...items);
  setStatus(scenesStatus, story.scenes.length === 0 ? "No scene yet. Add the first one below." : "");
}

storyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = storyForm.querySelector("button");
  button.disabled = true;
  setStatus(storyStatus, "Saving…", "loading");
  try {
    await api(`/stories/${id}`, "PATCH", {
      title: storyForm.elements.title.value,
      summary: storyForm.elements.summary.value,
      startSceneId: storyForm.elements.start.value === "" ? null : Number(storyForm.elements.start.value),
    });
    await load();
    setStatus(storyStatus, "Saved.");
  } catch (error) {
    setStatus(storyStatus, "Could not save: " + error.message, "error");
  }
  button.disabled = false;
});

sceneForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = sceneForm.querySelector("button");
  button.disabled = true;
  setStatus(scenesStatus, "Adding the scene…", "loading");
  try {
    await api(`/stories/${id}/scenes`, "POST", { title: sceneForm.elements.title.value });
    sceneForm.reset();
    await load();
  } catch (error) {
    setStatus(scenesStatus, "Could not add the scene: " + error.message, "error");
  }
  button.disabled = false;
});

publishButton.addEventListener("click", async () => {
  publishButton.disabled = true;
  problems.hidden = true;
  setStatus(publishStatus, "Checking the story…", "loading");
  try {
    await api(`/stories/${id}/publish`, "POST");
    await load();
    setStatus(publishStatus, "Published.");
  } catch (error) {
    setStatus(publishStatus, "Refused: " + error.message, "error");
    if (error.details) showProblems(error.details);
  }
  publishButton.disabled = false;
});

// Turns the "details" object of a refused publication into readable lines.
function showProblems(details) {
  const lines = [];
  if (details.missingStart) {
    lines.push(el("p", "No start scene is set. Choose one in the details above."));
  }
  if (details.unreachable.length > 0) {
    lines.push(el("p", "These scenes cannot be reached from the start:"), sceneLinks(details.unreachable));
  }
  if (details.deadEnds.length > 0) {
    lines.push(
      el("p", "These scenes have no choice and are not marked as an ending:"),
      sceneLinks(details.deadEnds),
    );
  }
  problems.replaceChildren(...lines);
  problems.hidden = false;
}

function sceneLinks(scenes) {
  const ul = el("ul");
  for (const scene of scenes) {
    const li = el("li");
    li.append(link(`scene.html?id=${scene.id}`, scene.title));
    ul.append(li);
  }
  return ul;
}

deleteButton.addEventListener("click", async () => {
  if (!confirm("Delete this story and all its scenes?")) return;
  deleteButton.disabled = true;
  setStatus(deleteStatus, "Deleting…", "loading");
  try {
    await api(`/stories/${id}`, "DELETE");
    location.href = "index.html";
  } catch (error) {
    setStatus(deleteStatus, "Could not delete: " + error.message, "error");
    deleteButton.disabled = false;
  }
});

load();
