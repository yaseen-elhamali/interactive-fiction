import { api, setStatus, el, link } from "./api.js";

const PER_PAGE = 5;

const status = document.querySelector("#status");
const list = document.querySelector("#stories");
const filters = document.querySelector("#filters");
const prev = document.querySelector("#prev");
const next = document.querySelector("#next");
const pageInfo = document.querySelector("#page-info");
const createForm = document.querySelector("#create");
const createStatus = document.querySelector("#create-status");

let page = 1;

async function load() {
  setStatus(status, "Loading the stories…", "loading");

  const params = new URLSearchParams({ page, perPage: PER_PAGE });
  if (filters.elements.q.value.trim() !== "") params.set("q", filters.elements.q.value.trim());
  if (filters.elements.published.value !== "") params.set("published", filters.elements.published.value);

  try {
    const result = await api("/stories?" + params);
    render(result);
    setStatus(status, result.total === 0 ? "No story to show." : "");
  } catch (error) {
    list.replaceChildren();
    setStatus(status, "Could not load the stories: " + error.message, "error");
  }
}

function render(result) {
  const items = result.stories.map((story) => {
    const li = el("li", "", "card");

    const title = el("h2", story.title);
    title.append(" ", el("span", story.published ? "published" : "draft", "badge " + (story.published ? "green" : "grey")));

    const count = story._count.scenes;
    const info = el("p", `${story.summary} (${count} scene${count === 1 ? "" : "s"})`, "muted");

    const actions = el("p", "", "row");
    if (story.published) {
      actions.append(link(`play.html?story=${story.id}`, "Play", "button"));
    }
    actions.append(link(`story.html?id=${story.id}`, "Edit", "button secondary"));

    li.append(title, info, actions);
    return li;
  });
  list.replaceChildren(...items);

  const lastPage = Math.max(1, Math.ceil(result.total / result.perPage));
  pageInfo.textContent = `Page ${result.page} of ${lastPage}`;
  prev.disabled = result.page <= 1;
  next.disabled = result.page >= lastPage;
}

filters.addEventListener("submit", (event) => {
  event.preventDefault();
  page = 1;
  load();
});

prev.addEventListener("click", () => {
  page = page - 1;
  load();
});

next.addEventListener("click", () => {
  page = page + 1;
  load();
});

createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = createForm.querySelector("button");
  button.disabled = true;
  setStatus(createStatus, "Creating…", "loading");

  try {
    await api("/stories", "POST", {
      title: createForm.elements.title.value,
      summary: createForm.elements.summary.value,
    });
    createForm.reset();
    setStatus(createStatus, "Story created.");
    page = 1;
    await load();
  } catch (error) {
    setStatus(createStatus, "Could not create the story: " + error.message, "error");
  }
  button.disabled = false;
});

load();
