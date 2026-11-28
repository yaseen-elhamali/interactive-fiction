import { api, setStatus, el } from "./api.js";

// The id is in the address: scene.html?id=12
const id = new URLSearchParams(location.search).get("id");

const status = document.querySelector("#status");
const editor = document.querySelector("#editor");
const heading = document.querySelector("#heading");
const back = document.querySelector("#back");
const sceneForm = document.querySelector("#scene-form");
const sceneStatus = document.querySelector("#scene-status");
const choiceList = document.querySelector("#choices");
const choicesStatus = document.querySelector("#choices-status");
const choiceForm = document.querySelector("#choice-form");
const deleteButton = document.querySelector("#delete");
const deleteStatus = document.querySelector("#delete-status");
const blockers = document.querySelector("#blockers");

let storyId = null;

async function load() {
  setStatus(status, "Loading the scene…", "loading");
  try {
    const scene = await api(`/scenes/${id}`);
    // The possible targets: the scenes of the same story.
    const scenes = await api(`/stories/${scene.story.id}/scenes`);
    render(scene, scenes);
    editor.hidden = false;
    setStatus(status, "");
  } catch (error) {
    editor.hidden = true;
    setStatus(status, "Could not load this scene: " + error.message, "error");
  }
}

function render(scene, scenes) {
  storyId = scene.story.id;
  heading.textContent = scene.title;
  back.textContent = "Back to " + scene.story.title;
  back.href = `story.html?id=${storyId}`;

  sceneForm.elements.title.value = scene.title;
  sceneForm.elements.body.value = scene.body;
  sceneForm.elements.ending.checked = scene.isEnding;

  const options = scenes.map((s) => new Option(s.title, s.id));
  choiceForm.elements.target.replaceChildren(...options);

  const items = scene.choicesFrom.map((choice) => {
    const li = el("li");
    li.append(el("strong", choice.label), " → " + choice.toScene.title + " ");
    const edit = el("button", "Edit", "secondary small");
    edit.type = "button";
    edit.setAttribute("aria-label", `Edit the choice ${choice.label}`);
    edit.addEventListener("click", () => editChoice(choice, edit));
    li.append(edit, " ");
    const remove = el("button", "Delete", "danger small");
    remove.type = "button";
    remove.setAttribute("aria-label", `Delete the choice ${choice.label}`);
    remove.addEventListener("click", () => deleteChoice(choice.id, remove));
    li.append(remove);
    return li;
  });
  choiceList.replaceChildren(...items);
  setStatus(choicesStatus, items.length === 0 ? "No choice yet." : "");
}

sceneForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = sceneForm.querySelector("button");
  button.disabled = true;
  setStatus(sceneStatus, "Saving…", "loading");
  try {
    await api(`/scenes/${id}`, "PATCH", {
      title: sceneForm.elements.title.value,
      body: sceneForm.elements.body.value,
      isEnding: sceneForm.elements.ending.checked,
    });
    await load();
    setStatus(sceneStatus, "Saved.");
  } catch (error) {
    setStatus(sceneStatus, "Could not save: " + error.message, "error");
  }
  button.disabled = false;
});

choiceForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = choiceForm.querySelector("button");
  button.disabled = true;
  setStatus(choicesStatus, "Adding the choice…", "loading");
  try {
    await api(`/scenes/${id}/choices`, "POST", {
      label: choiceForm.elements.label.value,
      toSceneId: Number(choiceForm.elements.target.value),
    });
    choiceForm.reset();
    await load();
  } catch (error) {
    setStatus(choicesStatus, "Could not add the choice: " + error.message, "error");
  }
  button.disabled = false;
});
async function editChoice(choice, button) {
  const label = prompt("New text for this choice:", choice.label);
  if (label === null) return;

  button.disabled = true;
  setStatus(choicesStatus, "Saving the choice…", "loading");
  try {
    await api(`/choices/${choice.id}`, "PATCH", { label });
    await load();
  } catch (error) {
    setStatus(choicesStatus, "Could not edit the choice: " + error.message, "error");
    button.disabled = false;
  }
}
async function deleteChoice(choiceId, button) {
  button.disabled = true;
  setStatus(choicesStatus, "Deleting the choice…", "loading");
  try {
    await api(`/choices/${choiceId}`, "DELETE");
    await load();
  } catch (error) {
    setStatus(choicesStatus, "Could not delete the choice: " + error.message, "error");
    button.disabled = false;
  }
}

deleteButton.addEventListener("click", async () => {
  if (!confirm("Delete this scene?")) return;
  deleteButton.disabled = true;
  blockers.hidden = true;
  setStatus(deleteStatus, "Deleting…", "loading");
  try {
    await api(`/scenes/${id}`, "DELETE");
    location.href = `story.html?id=${storyId}`;
  } catch (error) {
    setStatus(deleteStatus, "Refused: " + error.message, "error");
    if (error.details) showBlockers(error.details.incomingChoices);
    deleteButton.disabled = false;
  }
});

// The server refuses to delete a scene that other scenes lead to,
// and says which choices are in the way.
function showBlockers(choices) {
  const ul = el("ul");
  for (const choice of choices) {
    ul.append(el("li", `"${choice.label}" in the scene "${choice.fromScene.title}"`));
  }
  blockers.replaceChildren(el("p", "Delete these choices first:"), ul);
  blockers.hidden = false;
}

load();
