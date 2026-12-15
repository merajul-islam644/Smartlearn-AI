import { readDb } from "./db";
import type { LibraryItem, User } from "./types";

/** Shared context/system prompt for the AI tutor — used by both the
 * request/response chat route and the streaming route. */
export function buildChatSystem(
  user: User,
  deck: LibraryItem | undefined,
  viewingTitle: string | undefined,
): string {
  const db = readDb();
  const now = Date.now();
  const decks = db.items.filter(
    (i) => i.userId === user.id && i.status === "saved" && i.type === "deck",
  );
  const dueCount = (item: LibraryItem) =>
    (item.cards ?? []).filter(
      (c) => c.sched.reps > 0 && new Date(c.sched.dueAt).getTime() <= now,
    ).length;

  const librarySummary = [
    `Learner: ${user.name}.`,
    decks.length > 0
      ? `Saved decks: ${decks
          .map((d) => `“${d.title}” (${(d.cards ?? []).length} cards, ${dueCount(d)} due)`)
          .join("; ")}.`
      : "The learner has no saved decks yet.",
    deck
      ? `Current deck “${deck.title}”: ${(deck.cards ?? []).length} cards, ${dueCount(deck)} due now.`
      : viewingTitle
        ? `The learner is viewing “${viewingTitle}”.`
        : "",
  ]
    .filter(Boolean)
    .join(" ");

  return [
    "You are the SmartLearn AI study assistant inside a learning workspace.",
    "Help the learner decide what to study, explain concepts from their material when they ask, and explain how spaced repetition works.",
    "Be concise: 1–3 short paragraphs maximum. Plain verbs, no filler.",
    "You may only reference the learner’s decks, sources, and stats listed below — never invent decks, scores, or citations. If asked about material you don’t have, say so and suggest creating a source for it.",
    librarySummary,
  ]
    .filter(Boolean)
    .join(" ");
}
