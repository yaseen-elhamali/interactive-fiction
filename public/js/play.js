import { api, setStatus, el, link } from "./api.js";

// play.html?story=3 starts a new playthrough.
// play.html?play=7  continues playthrough 7 (this is what a refresh does).
const params = new URLSearchParams(location.search);
let playId = params.get("play");

const status = document.querySelector("#status");
const storyLine = document.querySelector("#story");
const title = document.querySelector("#title");
const body = document.querySelector("#body");
const choices = document.querySelector("#choices");

async function start() {
  setStatus(status, "Loading…", "loading");
  try {
    let state;
    if (playId === null) {
      state = await api("/plays", "POST", { storyId: Number(params.get("story")) });
      playId = state.id;
      // Keep the playthrough id in the address, so a refresh continues the game.
      history.replaceState(null, "", `play.html?play=${playId}`);
    } else {
      state = await api(`/plays/${playId}`);
    }
    render(state);
    setStatus(status, "");
  } catch (error) {
    setStatus(status, "Could not start: " + error.message, "error");
  }
}

// The browser only displays what the server says. It never decides
// which scene comes next: it sends a choice id and shows the answer.
function render(state) {
  storyLine.textContent = `${state.story.title} · playthrough #${state.id}`;
  title.textContent = state.scene.title;

  const paragraphs = state.scene.body.split("\n").map((text) => el("p", text));
  body.replaceChildren(...paragraphs);

  const buttons = state.choices.map((choice) => {
    const button = el("button", choice.label);
    button.type = "button";
    button.addEventListener("click", () => choose(choice.id));
    return button;
  });

  if (buttons.length === 0) {
    const message = state.scene.isEnding ? "The end." : "There is no way out of this scene.";
    choices.replaceChildren(
      el("p", message, "end"),
      link(`play.html?story=${state.story.id}`, "Play again", "button"),
      link("index.html", "Back to the stories", "button secondary"),
    );
  } else {
    choices.replaceChildren(...buttons);
  }

  title.focus();
}

async function choose(choiceId) {
  // Disabled while the request is in flight, so a double click sends one move.
  const buttons = choices.querySelectorAll("button");
  for (const button of buttons) button.disabled = true;
  setStatus(status, "…", "loading");

  try {
    const state = await api(`/plays/${playId}/choices`, "POST", { choiceId });
    render(state);
    setStatus(status, "");
  } catch (error) {
    setStatus(status, "Move refused: " + error.message, "error");
    for (const button of buttons) button.disabled = false;
  }
}

start();
