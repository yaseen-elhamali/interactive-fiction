# Interactive Fiction

Write and play branching, choose-your-own-adventure stories.
Web Programming 2 project: Node + Express, SQLite through Prisma 7, vanilla JavaScript.

A story is a graph: scenes are the nodes, choices are the edges.

**Authors:** TODO name 1, TODO name 2

**Video demonstration:** TODO link

## Install and run

Needs Node 20.19 or more recent (Node 22 or 24 recommended).

```bash
git clone TODO-repository-url
cd interactive-fiction
npm install
npm run setup     # generates the Prisma client, applies the migration, loads the seed stories
npm start         # http://localhost:3000
```

`npm run setup` empties the database before loading the two seed stories
("The Cellar", published, and "The Lighthouse", a draft broken on purpose).

```bash
npm test          # unit tests + integration tests over HTTP, on a separate test.db
```

## Who did what

TODO: replace with the real split, by name.

|               | TODO name 1                               | TODO name 2                               |
| ------------- | ----------------------------------------- | ----------------------------------------- |
| Database      | `Story`, `Scene`                          | `Choice`, `Playthrough`                   |
| API           | story and scene CRUD, publishing          | choices, starting and advancing a play    |
| Front         | story list, story editor, scene editor    | choice editor, player screen              |
| Rule owned    | rule 3, graph validation (`src/graph.js`) | rule 2, move legality (`src/routes/plays.js`) |
| Tests         | `test/graph.test.js`, publish tests       | rule 1 and rule 2 tests                   |

## Level reached

We believe we reached **level 18**.

- Level 10: runs from a clean clone with the three commands above, migration committed, list and creation form work.
- Level 13: full CRUD on stories and scenes, choices created and deleted, status codes 200 / 201 / 204 / 400 / 404, server-side validation shown on screen, three states on every screen, `res.ok` checked in one place (`public/js/api.js`), 404 layer then error handler.
- Level 16: `Playthrough` stores the current scene, rules 1 and 2 enforced, scene deletion handled, Prisma codes mapped in `src/errors.js`, unit and integration tests.
- Level 18: rule 3 with a structured `details` object, tests for the three rules, paginated and filtered list with `perPage` capped at 50, decisions documented below.

Bonus: only the accessibility basics (labels on every field, `aria-live` status messages, visible focus, the player is usable with the keyboard).

## Project layout

```
prisma/schema.prisma    the four models
prisma.config.mjs       database address for the Prisma CLI
src/db.js               Prisma client with the better-sqlite3 adapter
src/app.js              Express app: routes, then 404, then error handler
src/errors.js           HttpError, 404 layer, central error handler
src/validate.js         converting and checking input
src/graph.js            rule 3: reachability and dead ends
src/draft.js            a changed story goes back to draft
src/routes/             stories, scenes, choices, plays
public/                 the four screens (HTML + ES modules)
test/                   node:test
```

## The API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/stories` | `?published=true|false` `?q=` `?page=` `?perPage=` (max 50) |
| POST | `/api/stories` | 201 |
| GET | `/api/stories/:id` | with its scenes |
| PATCH | `/api/stories/:id` | title, summary, startSceneId |
| POST | `/api/stories/:id/publish` | 409 with `details` if the graph is broken |
| DELETE | `/api/stories/:id` | 204 |
| GET, POST | `/api/stories/:id/scenes` | |
| GET, PATCH, DELETE | `/api/scenes/:id` | DELETE is 409 if other scenes lead here |
| POST | `/api/scenes/:id/choices` | 400 if the target is in another story |
| PATCH, DELETE | `/api/choices/:id` | |
| POST | `/api/plays` | `{ storyId }`, 409 if the story is not published |
| GET | `/api/plays/:id` | the current scene and its choices |
| POST | `/api/plays/:id/choices` | `{ choiceId }`, 409 if the move is illegal |

## The three rules

**Rule 1, a choice stays inside its story** (`checkTarget` in `src/routes/choices.js`).
The target scene is loaded and its `storyId` compared with the story of the scene the choice leaves. Different story, or no such scene: 400. Used when a choice is created and when it is edited.

**Rule 2, a move must be legal** (`POST /api/plays/:id/choices` in `src/routes/plays.js`).
The request only carries a `choiceId`. The current scene is read from the `Playthrough` row, and the move is accepted only if `choice.fromSceneId === play.currentSceneId`. Since a scene belongs to exactly one story, this one comparison also refuses a choice from another story. If the browser said which scene it was on, a player could reach the ending by typing a number.

**Rule 3, a story cannot be published broken** (`src/graph.js`).
`checkGraph` builds, for each scene, the list of scenes its choices lead to, then walks from the start scene keeping a set of the scenes already reached. Scenes not in the set are unreachable; scenes with no choice that are not endings are dead ends. Each scene and each choice is looked at once, so the cost grows with scenes + choices: nothing for a story of two hundred scenes. The set is also what stops the walk on a story with a loop.

## Decisions

**The start scene is a `startSceneId` on `Story`, not an `isStart` flag on `Scene`.**
With one column on the story, "at most one start" is true by construction: the database cannot hold two. With a flag, our code would have to keep exactly one scene flagged at all times. The cost: a second relation between `Story` and `Scene`, so both relations must be named; the field has to be optional because the story exists before its first scene; and the API must check that the scene belongs to the story (400 otherwise).

**Why the relations are named.**
`Choice` points at `Scene` twice (`fromScene` and `toScene`), and `Story` and `Scene` are linked twice (`scenes` and `startScene`). Without names Prisma cannot tell which field on one side matches which field on the other, and refuses the schema as ambiguous. The names (`ChoiceFrom`, `ChoiceTo`, `StoryScenes`, `StartScene`) pair them up.

**Why an illegal move is 409 and not 400.**
400 means the request itself is wrong: a missing field, a `choiceId` that is not a number. An illegal move is a well-formed request that is refused because of where the game currently is. The same request would succeed from another scene. That is a conflict with the state of the resource: 409. Same reasoning for a refused publication, a duplicate scene title and playing a draft.

**`onDelete` on each relation.**

| Relation | onDelete | Why |
| --- | --- | --- |
| `Scene.story` | Cascade | a scene has no meaning without its story |
| `Story.startScene` | SetNull | deleting the start scene must not delete the story; it just has no start any more |
| `Choice.fromScene` | Cascade | a choice belongs to the scene it leaves |
| `Choice.toScene` | Cascade | needed so that deleting a whole story works, see below |
| `Playthrough.story` | Cascade | a playthrough of a deleted story is useless |
| `Playthrough.currentScene` | Cascade | a player standing on a deleted scene has nowhere to be |

**Deleting a scene that other choices point at is refused with 409.**
The response lists the choices in the way, and the screen shows them. We preferred refusing to silently deleting choices the author wrote in other scenes. The check is in the route and not in the database: with `Restrict` on `Choice.toScene`, SQLite also blocks the deletion of a whole story as soon as two of its scenes point at each other (we tried it). So the database cascades, which only matters when a story is deleted, and the route protects the single-scene case.

**Only published stories can be played, and editing a published story sends it back to draft.**
Otherwise publishing would check the graph once and the author could break it one minute later. Any change to scenes, choices or the start scene sets `published` to false (`src/draft.js`); the story must be published, and so checked, again.

**Scene titles are unique inside a story** (`@@unique([storyId, title])`).
Targets are picked by title in the choice editor, and the publish refusal names scenes by title, so two scenes with the same title would be confusing. A duplicate raises Prisma `P2002`, mapped to 409.

**Identity comes from the path or the database, never from the query string.**
The query string is only used for filtering and paging the list. The story of a choice is found through its scene; the story and the scene of a playthrough are read from its row.

## What does not work, or is missing

- A choice cannot be edited from the screen (the API has `PATCH /api/choices/:id`): delete it and create it again.
- Saving a scene sends a published story back to draft even if only the text changed.
- Playthroughs are never deleted, except with their story.
- No bonus feature besides the accessibility basics: no export/import, no graph preview, no "go back" in the player, no deployment.
