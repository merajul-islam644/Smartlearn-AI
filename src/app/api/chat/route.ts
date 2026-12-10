import { readDb, userItem, userSource } from "@/lib/db";
import { apiError, badFields, json, readJson, withUser } from "@/lib/api-helpers";
import { aiAvailable } from "@/lib/ai";
import type { ChatLink } from "@/lib/chat-types";
import type { LibraryItem, User } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* AI chat assistant (spec §1: contextual, explainable, controllable).
 * - With AI_API_KEY/AI_BASE_URL/AI_MODEL configured: real LLM replies, grounded
 *   in the user's library and the deck they're looking at.
 * - Without: an honest offline assistant that answers from the user's real
 *   data (due workload, stats, deck lookups, how-to guidance). It never
 *   pretends to be an LLM — the UI labels the mode. */

interface ChatBody {
  message?: string;
  itemId?: string;
  itemKind?: "deck" | "notes" | "source";
}

export async function GET() {
  return withUser(async () => {
    return json({ mode: aiAvailable() ? "llm" : "offline" });
  });
}

/* Basic per-user rate limit (spec §13: add rate limits). */
const hits = new Map<string, number[]>();
function rateLimited(userId: string): boolean {
  const now = Date.now();
  const list = (hits.get(userId) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(userId, list);
  return list.length > 20;
}

export async function POST(req: Request) {
  return withUser(async (user) => {
    const body = await readJson<ChatBody>(req);
    const message = body?.message?.trim() ?? "";
    if (message.length === 0) return badFields("Type a question first.");
    if (message.length > 2000) return badFields("Keep questions under 2000 characters.");
    if (rateLimited(user.id)) {
      return apiError(429, "You’re sending messages very quickly.", "Wait a few seconds and try again.", "rate_limited");
    }

    // Ownership check on any referenced resource.
    let deck: LibraryItem | undefined;
    let viewingTitle: string | undefined;
    if (body?.itemId) {
      if (body.itemKind === "source") {
        const source = userSource(readDb(), user.id, body.itemId);
        if (source) viewingTitle = source.title;
      } else {
        const item = userItem(readDb(), user.id, body.itemId);
        if (item) {
          deck = item.type === "deck" ? item : undefined;
          viewingTitle = item.title;
        }
      }
    }

    if (aiAvailable()) {
      return json(await llmReply(user, message, deck, viewingTitle));
    }
    return json(offlineReply(user, message, deck, viewingTitle));
  });
}

/* ------------------------------ offline ------------------------------ */

function deckDueCounts(item: LibraryItem, now: number) {
  const cards = item.cards ?? [];
  return {
    total: cards.length,
    due: cards.filter((c) => c.sched.reps > 0 && new Date(c.sched.dueAt).getTime() <= now).length,
    fresh: cards.filter((c) => c.sched.reps === 0).length,
    mastered: cards.filter((c) => c.status === "mastered").length,
  };
}

function offlineReply(
  user: User,
  message: string,
  deck: LibraryItem | undefined,
  viewingTitle: string | undefined,
): { reply: string; links: ChatLink[]; mode: "offline" } {
  const db = readDb();
  const q = message.toLowerCase();
  const links: ChatLink[] = [];
  const now = Date.now();

  const allDecks = db.items.filter(
    (i) => i.userId === user.id && i.status === "saved" && i.type === "deck",
  );

  /* Deck-context questions (the panel was opened from a deck page) */
  if (deck) {
    const cards = deck.cards ?? [];
    const counts = deckDueCounts(deck, now);
    const lapsed = cards
      .filter((c) => c.sched.lapses > 0)
      .sort((a, b) => b.sched.lapses - a.sched.lapses);

    if (/(hard|difficult|weak|struggl|again|lapse)/.test(q)) {
      links.push({ label: `Study “${deck.title}”`, href: `/flashcards/decks/${deck.id}/study` });
      return {
        reply:
          lapsed.length === 0
            ? `No card in “${deck.title}” has lapsed so far, so nothing is flagged as difficult yet. Cards you rate “Again” or “Hard” will be tracked here.`
            : `${lapsed.length} card${lapsed.length === 1 ? "" : "s"} in “${deck.title}” ${lapsed.length === 1 ? "has" : "have"} lapsed before. The weakest: ${lapsed
                .slice(0, 3)
                .map((c) => `“${c.front.slice(0, 60)}${c.front.length > 60 ? "…" : ""}” (${c.sched.lapses}×)`)
                .join(", ")}. A short session on these is the best use of five minutes.`,
        links,
        mode: "offline",
      };
    }
    if (/(due|review|study|new|progress|how many|status)/.test(q)) {
      links.push({ label: `Study “${deck.title}”`, href: `/flashcards/decks/${deck.id}/study` });
      return {
        reply: `“${deck.title}” right now: ${counts.total} cards — ${counts.fresh} new, ${counts.due} due for review, ${counts.mastered} mastered. ${
          counts.due > 0
            ? "Start with the due cards; they sit at the front of the session queue."
            : counts.fresh > 0
              ? "No reviews are waiting, so this is a good moment to learn new cards."
              : "Everything is scheduled — spaced repetition will resurface cards as they come due."
        }`,
        links,
        mode: "offline",
      };
    }
  }

  /* What should I study / due workload */
  if (/(due|what should i (study|do|review)|study now|review|next|workload)/.test(q)) {
    if (allDecks.length === 0) {
      return {
        reply:
          "You don’t have any saved decks yet. Turn a website, PDF, or pasted notes into flashcards first — then I can point you to exactly what to study.",
        links: [{ label: "Create study material", href: "/create" }],
        mode: "offline",
      };
    }
    let dueTotal = 0;
    let overdue = 0;
    const dayStart = new Date().setHours(0, 0, 0, 0);
    const ranked = allDecks
      .map((d) => ({ deck: d, ...deckDueCounts(d, now) }))
      .map((r) => {
        for (const c of r.deck.cards ?? []) {
          if (c.sched.reps === 0) continue;
          const t = new Date(c.sched.dueAt).getTime();
          if (t <= now) {
            dueTotal++;
            if (t < dayStart) overdue++;
          }
        }
        return r;
      })
      .sort((a, b) => b.due - a.due || b.fresh - a.fresh);
    const top = ranked[0];
    links.push({ label: `Study “${top.deck.title}”`, href: `/flashcards/decks/${top.deck.id}/study` });
    return {
      reply:
        dueTotal === 0
          ? `No cards are due right now across your ${allDecks.length} deck${allDecks.length === 1 ? "" : "s"}. “${top.deck.title}” has ${top.fresh} new card${top.fresh === 1 ? "" : "s"} if you want to get ahead.`
          : `${dueTotal} card${dueTotal === 1 ? " is" : "s are"} due${overdue > 0 ? ` (${overdue} past their ideal date)` : ""}. Start with “${top.deck.title}” — due cards come first in the session queue.`,
      links,
      mode: "offline",
    };
  }

  /* Progress */
  if (/(progress|stat|how am i doing|consistency|streak|time spent|reviewed)/.test(q)) {
    const myReviews = db.reviews.filter((r) => r.userId === user.id);
    const mySessions = db.studySessions.filter((s) => s.userId === user.id);
    const minutes = Math.round(mySessions.reduce((n, s) => n + s.seconds, 0) / 60);
    const days = new Set(myReviews.map((r) => r.reviewedAt.slice(0, 10))).size;
    links.push({ label: "See full progress", href: "/progress" });
    return {
      reply:
        myReviews.length === 0
          ? "No study history yet. Finish a review session and I’ll be able to summarize your activity and recall quality here."
          : `All time: ${mySessions.length} session${mySessions.length === 1 ? "" : "s"}, about ${minutes} minute${minutes === 1 ? "" : "s"} of study, ${myReviews.length} card review${myReviews.length === 1 ? "" : "s"} across ${days} day${days === 1 ? "" : "s"}. The Progress page breaks this down by day, recall quality, and upcoming workload.`,
      links,
      mode: "offline",
    };
  }

  /* How scheduling works */
  if (/(spaced|schedul|how (does|do) (the |a )?(review|card|algorithm)|sm-?2|when.*(come back|return))/.test(q)) {
    return {
      reply:
        "Every card carries its own schedule. After you see the answer you rate it Again, Hard, Good, or Easy: “Again” brings it back in 10 minutes, while Good and Easy push it days into the future. The interval grows each time you succeed — that’s the spacing effect. Cards rated Again or Hard are counted as difficult on the deck page, and the completion screen can re-queue them immediately.",
      links: [{ label: "Your flashcards", href: "/flashcards" }],
      mode: "offline",
    };
  }

  /* How to create */
  if (/(how (do i|to) (add|create|make|import|start|turn)|new deck|paste|upload|website|pdf)/.test(q)) {
    return {
      reply:
        "Use Create in the top bar (or the center + button on mobile). Pick Website URL, PDF, or Pasted text — SmartLearn extracts the content, you review the outline, choose flashcards or notes, then edit the draft before saving. Websites and PDFs never need an AI provider.",
      links: [{ label: "Create learning material", href: "/create" }],
      mode: "offline",
    };
  }

  /* Find a deck or note by title */
  const keywords = q
    .replace(/(find|search|show|open|where is|list|my|deck|decks|note|notes|about|the|me|a|an)\b/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  if (keywords.length > 0) {
    const matches = db.items.filter(
      (i) => i.userId === user.id && i.status === "saved" && keywords.some((k) => i.title.toLowerCase().includes(k)),
    );
    if (matches.length > 0) {
      for (const m of matches.slice(0, 4)) {
        links.push({
          label: m.type === "deck" ? `Deck: ${m.title}` : `Notes: ${m.title}`,
          href: m.type === "deck" ? `/flashcards/decks/${m.id}` : `/library/items/${m.id}`,
        });
      }
      return {
        reply: `Found ${matches.length} saved item${matches.length === 1 ? "" : "s"} matching “${keywords.join(" ")}”:`,
        links,
        mode: "offline",
      };
    }
  }

  /* Greeting */
  if (/^(hi|hello|hey|yo)\b/.test(q)) {
    return {
      reply: `Hi ${user.name.split(" ")[0]}! I can point you to what’s due, summarize your progress, find items in your library, or explain how review scheduling works.`,
      links: [],
      mode: "offline",
    };
  }

  /* Fallback — honest about what this assistant is */
  if (viewingTitle) {
    links.push({ label: `Open “${viewingTitle}”`, href: "/library" });
  }
  return {
    reply:
      "I’m the offline assistant — I answer from your library, not from an AI model. Try: “what should I study”, “how am I doing”, “how does spaced repetition work”, or name a deck. Full AI tutoring needs an AI provider configured on this server.",
    links,
    mode: "offline",
  };
}

/* -------------------------------- llm -------------------------------- */

async function llmReply(
  user: User,
  message: string,
  deck: LibraryItem | undefined,
  viewingTitle: string | undefined,
): Promise<{ reply: string; links: ChatLink[]; mode: "llm" }> {
  const db = readDb();
  const decks = db.items.filter(
    (i) => i.userId === user.id && i.status === "saved" && i.type === "deck",
  );
  const now = Date.now();
  const librarySummary = [
    `Learner: ${user.name}.`,
    decks.length > 0
      ? `Saved decks: ${decks
          .map((d) => {
            const c = deckDueCounts(d, now);
            return `“${d.title}” (${c.total} cards, ${c.due} due)`;
          })
          .join("; ")}.`
      : "The learner has no saved decks yet.",
    deck
      ? `Current deck “${deck.title}”: ${(deck.cards ?? []).length} cards, ${deckDueCounts(deck, now).due} due now.`
      : viewingTitle
        ? `The learner is viewing “${viewingTitle}”.`
        : "",
  ]
    .filter(Boolean)
    .join(" ");

  const system = [
    "You are the SmartLearn AI study assistant inside a learning workspace.",
    "Help the learner decide what to study, explain concepts from their material when they ask, and explain how spaced repetition works.",
    "Be concise: 1–3 short paragraphs maximum. Plain verbs, no filler.",
    "You may only reference the learner’s decks, sources, and stats listed below — never invent decks, scores, or citations. If asked about material you don’t have, say so and suggest creating a source for it.",
    librarySummary,
  ]
    .filter(Boolean)
    .join(" ");

  try {
    const res = await fetch(
      `${process.env.AI_BASE_URL!.replace(/\/$/, "")}/chat/completions`,
      {
        method: "POST",
        signal: AbortSignal.timeout(45_000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.AI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.AI_MODEL,
          temperature: 0.5,
          max_tokens: 500,
          messages: [
            { role: "system", content: system },
            { role: "user", content: message },
          ],
        }),
      },
    );
    if (!res.ok) {
      return {
        reply: `The AI provider answered with HTTP ${res.status}. Try again in a moment — or ask the offline assistant’s staples: “what should I study”.`,
        links: [],
        mode: "llm",
      };
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const reply = data.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      return {
        reply: "The AI provider returned an empty reply. Try rephrasing your question.",
        links: [],
        mode: "llm",
      };
    }
    const links: ChatLink[] = [];
    if (deck) links.push({ label: `Open “${deck.title}”`, href: `/flashcards/decks/${deck.id}` });
    return { reply, links, mode: "llm" };
  } catch {
    return {
      reply:
        "I couldn’t reach the AI provider just now. Your question wasn’t lost — send it again in a moment.",
      links: [],
      mode: "llm",
    };
  }
}
