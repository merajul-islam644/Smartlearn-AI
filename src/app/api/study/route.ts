import { readDb, recordReview, recordSession, saveDb, userItem } from "@/lib/db";
import { apiError, badFields, json, readJson, withUser } from "@/lib/api-helpers";
import { schedule } from "@/lib/schedule";
import type { Rating } from "@/lib/types";

export const dynamic = "force-dynamic";

interface StudyPayload {
  itemId?: string;
  sessionSeconds?: number;
  results?: { cardId?: string; rating?: Rating }[];
}

/** Submit a finished study session: ratings are applied to schedules, review
 * history and session stats are recorded (spec §6.7, §12). */
export async function POST(req: Request) {
  return withUser(async (user) => {
    const body = await readJson<StudyPayload>(req);
    if (!body?.itemId) return badFields("Missing deck.");
    const results = (body.results ?? []).filter(
      (r): r is { cardId: string; rating: Rating } =>
        typeof r.cardId === "string" &&
        (r.rating === "again" || r.rating === "hard" || r.rating === "good" || r.rating === "easy"),
    );
    const sessionSeconds = Math.max(0, Math.round(body.sessionSeconds ?? 0));
    if (results.length === 0 && sessionSeconds === 0) {
      return badFields("No ratings were submitted.");
    }

    const db = readDb();
    const item = userItem(db, user.id, body.itemId);
    if (!item || !item.cards) return apiError(404, "Deck not found.", undefined, "not_found");

    const now = new Date();
    let again = 0, hard = 0, good = 0, easy = 0;

    for (const r of results) {
      const card = item.cards.find((c) => c.id === r.cardId);
      if (!card) continue;
      const updated = schedule(card, r.rating, now);
      card.status = updated.status;
      card.sched = updated.sched;
      if (r.rating === "again") again++;
      else if (r.rating === "hard") hard++;
      else if (r.rating === "good") good++;
      else easy++;
      recordReview(db, {
        userId: user.id,
        itemId: item.id,
        cardId: card.id,
        rating: r.rating,
        reviewedAt: now.toISOString(),
        nextReviewAt: card.sched.dueAt,
      });
    }

    if (sessionSeconds > 0) {
      // Only an explicit session-log call records a study session; per-rating
      // batches must not create phantom sessions.
      item.lastStudiedAt = now.toISOString();
      item.updatedAt = now.toISOString();
      recordSession(db, {
        userId: user.id,
        itemId: item.id,
        startedAt: new Date(now.getTime() - sessionSeconds * 1000).toISOString(),
        endedAt: now.toISOString(),
        seconds: sessionSeconds,
        reviewed: results.length,
        again,
        hard,
        good,
        easy,
      });
    } else if (results.length > 0) {
      item.lastStudiedAt = now.toISOString();
      item.updatedAt = now.toISOString();
    }
    saveDb(db);

    return json({
      applied: results.length,
      again,
      hard,
      good,
      easy,
      cards: item.cards,
    });
  });
}
