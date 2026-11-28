import { prisma } from "./db.js";

// A published story has passed the graph check. As soon as its scenes or
// choices change, that is no longer guaranteed, so it goes back to draft
// and has to be published (and checked) again.
export async function backToDraft(storyId) {
  await prisma.story.update({
    where: { id: storyId },
    data: { published: false },
  });
}
