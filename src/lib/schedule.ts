import type { CardStatus, Flashcard, Rating } from "./types";

const DAY_MS = 86_400_000;
const MIN_EASE = 1.3;
const MASTERED_DAYS = 21;

export function freshSched(): Flashcard["sched"] {
  return {
    intervalDays: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    dueAt: new Date().toISOString(),
  };
}

/** SM-2-derived scheduler — simple, predictable, and persistent (spec §6.7). */
export function schedule(card: Flashcard, rating: Rating, now = new Date()): Flashcard {
  const s = card.sched;
  let { intervalDays, ease, reps, lapses } = s;

  if (rating === "again") {
    lapses += 1;
    ease = Math.max(MIN_EASE, ease - 0.2);
    intervalDays = 0; // relearn in 10 minutes
    reps = 0;
  } else {
    reps += 1;
    if (rating === "hard") {
      ease = Math.max(MIN_EASE, ease - 0.15);
      intervalDays = intervalDays === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    } else if (rating === "good") {
      intervalDays = intervalDays === 0 ? 1 : Math.round(intervalDays * ease);
    } else {
      // easy
      ease = ease + 0.15;
      intervalDays = intervalDays === 0 ? 3 : Math.round(intervalDays * ease * 1.3);
    }
  }

  const dueAt =
    intervalDays === 0
      ? new Date(now.getTime() + 10 * 60 * 1000).toISOString()
      : new Date(now.getTime() + intervalDays * DAY_MS).toISOString();

  return {
    ...card,
    status: cardStatus(intervalDays, reps, lapses),
    sched: { intervalDays, ease, reps, lapses, dueAt, lastRatedAt: now.toISOString() },
  };
}

export function cardStatus(intervalDays: number, reps: number, lapses = 0): CardStatus {
  if (reps === 0) return lapses > 0 ? "learning" : "new";
  if (intervalDays >= MASTERED_DAYS) return "mastered";
  if (intervalDays >= 1) return "review";
  return "learning";
}

export function isDue(card: Flashcard, now = new Date()): boolean {
  return new Date(card.sched.dueAt).getTime() <= now.getTime();
}
