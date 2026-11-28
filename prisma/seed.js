import { prisma } from "../src/db.js";

// Creates a story with its scenes and choices.
// scenes:  [{ title, body, isEnding }], the first one is the start scene
// choices: [[fromTitle, label, toTitle]]
async function createStory({ title, summary, scenes, choices, published }) {
  const story = await prisma.story.create({ data: { title, summary } });

  const idOf = {};
  for (const scene of scenes) {
    const created = await prisma.scene.create({
      data: { ...scene, storyId: story.id },
    });
    idOf[scene.title] = created.id;
  }

  for (const [from, label, to] of choices) {
    await prisma.choice.create({
      data: { label, fromSceneId: idOf[from], toSceneId: idOf[to] },
    });
  }

  await prisma.story.update({
    where: { id: story.id },
    data: { startSceneId: idOf[scenes[0].title], published },
  });
}

// Deleting the stories deletes everything else through the cascades.
await prisma.story.deleteMany();

await createStory({
  title: "The Cellar",
  summary: "You wake up in the dark. Somewhere above you, a clock is ticking.",
  published: true,
  scenes: [
    {
      title: "The cellar",
      body: "You wake on cold stone. It is dark. The air smells of dust and old apples, and somewhere above you a clock is ticking.",
    },
    {
      title: "Matchlight",
      body: "The match flares. Shelves of empty jars, a staircase going up, and in the floor, half hidden under a rug, a trapdoor.",
    },
    {
      title: "The iron door",
      body: "Your fingers follow the wall until brick turns into cold iron. A door. There is a key in the lock, stiff with rust.",
    },
    {
      title: "The stairs",
      body: "The stairs end at a door bolted from the other side. The ticking is loud here, and under it, someone is humming.",
    },
    {
      title: "The clockmaker",
      body: "The humming stops. A voice, very close to the wood: \"Before I open, tell me. What time is it?\"",
    },
    {
      title: "The well",
      body: "Under the trapdoor there is no floor, only a wet breath of air. The match slips from your fingers and falls for a long time. You follow it.",
      isEnding: true,
    },
    {
      title: "The garden",
      body: "The key turns. Behind the door, a walled garden at dawn, and a gate left open. You do not look back.",
      isEnding: true,
    },
    {
      title: "The workshop",
      body: "The bolt slides. A hundred clocks, all showing midnight, and an old woman holding out an apron. \"You are late,\" she says. \"We have work to do.\"",
      isEnding: true,
    },
  ],
  choices: [
    ["The cellar", "Light a match", "Matchlight"],
    ["The cellar", "Feel along the wall", "The iron door"],
    ["Matchlight", "Climb the stairs", "The stairs"],
    ["Matchlight", "Open the trapdoor", "The well"],
    ["The iron door", "Turn the key", "The garden"],
    ["The iron door", "Go back and light a match", "Matchlight"],
    ["The stairs", "Knock", "The clockmaker"],
    ["The stairs", "Go back down", "Matchlight"],
    ["The clockmaker", "\"Midnight.\"", "The workshop"],
    ["The clockmaker", "Say nothing", "The cellar"],
  ],
});

// A draft that is broken on purpose, to try the publish button on.
await createStory({
  title: "The Lighthouse (draft)",
  summary: "Unfinished: one scene nobody can reach, and one dead end.",
  published: false,
  scenes: [
    { title: "The shore", body: "The boat leaves you on the rocks. The lighthouse is dark." },
    { title: "The lamp room", body: "At the top, the great lamp is cold. Someone has left a logbook open." },
    { title: "The boathouse", body: "Nets, oars, and a lantern still warm.", isEnding: true },
  ],
  choices: [["The shore", "Climb the stairs", "The lamp room"]],
});

console.log("Database seeded: 2 stories.");
await prisma.$disconnect();
