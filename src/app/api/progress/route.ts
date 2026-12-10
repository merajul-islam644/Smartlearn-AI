import { readDb } from "@/lib/db";
import { json, withUser } from "@/lib/api-helpers";
import type { Flashcard, Rating } from "@/lib/types";

export const dynamic = "force-dynamic";

const DAY_MS = 86_400_000;

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export interface ProgressPayload {
  totals: {
    sessions: number;
    seconds: number;
    cardsReviewed: number;
    activeDecks: number;
    savedDecks: number;
    savedNotes: number;
  };
  perDay: { date: string; reviews: number; minutes: number }[];
  ratingMix: Record<Rating, number>;
  retention: { confident: number; total: number };
  workload: { dueToday: number; overdue: number; next7Days: number[] };
  mastery: { new: number; learning: number; review: number; mastered: number };
  consistencyDays: number;
}

export async function GET() {
  return withUser(async (user) => {
    const db = readDb();
    const reviews = db.reviews.filter((r) => r.userId === user.id);
    const sessions = db.studySessions.filter((s) => s.userId === user.id);
    const items = db.items.filter(
      (i) => i.userId === user.id && i.status === "saved" && i.type === "deck",
    );

    // 30-day activity
    const perDay: { date: string; reviews: number; minutes: number }[] = [];
    const reviewByDay = new Map<string, number>();
    const minutesByDay = new Map<string, number>();
    for (const r of reviews) {
      const k = dayKey(new Date(r.reviewedAt));
      reviewByDay.set(k, (reviewByDay.get(k) ?? 0) + 1);
    }
    for (const s of sessions) {
      const k = dayKey(new Date(s.endedAt));
      minutesByDay.set(k, (minutesByDay.get(k) ?? 0) + s.seconds / 60);
    }
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * DAY_MS);
      const k = dayKey(d);
      perDay.push({
        date: k,
        reviews: reviewByDay.get(k) ?? 0,
        minutes: Math.round(minutesByDay.get(k) ?? 0),
      });
    }

    const ratingMix: Record<Rating, number> = { again: 0, hard: 0, good: 0, easy: 0 };
    for (const r of reviews) ratingMix[r.rating]++;

    const total = reviews.length;
    const confident = reviews.filter((r) => r.rating === "good" || r.rating === "easy").length;

    // Workload: upcoming due counts from real card schedules.
    const cards: Flashcard[] = items.flatMap((i) => i.cards ?? []);
    const now = Date.now();
    let dueToday = 0;
    let overdue = 0;
    const next7Days = [0, 0, 0, 0, 0, 0, 0];
    for (const c of cards) {
      const due = new Date(c.sched.dueAt).getTime();
      if (due <= now) {
        const dayStart = new Date().setHours(0, 0, 0, 0);
        if (due < dayStart) overdue++;
        else dueToday++;
      } else {
        const daysOut = Math.floor((due - now) / DAY_MS);
        if (daysOut < 7) next7Days[daysOut]++;
      }
    }

    const mastery = { new: 0, learning: 0, review: 0, mastered: 0 };
    for (const c of cards) mastery[c.status]++;

    const consistencyDays = new Set(reviews.map((r) => dayKey(new Date(r.reviewedAt)))).size;

    const payload: ProgressPayload = {
      totals: {
        sessions: sessions.length,
        seconds: sessions.reduce((n, s) => n + s.seconds, 0),
        cardsReviewed: reviews.length,
        activeDecks: items.filter((i) => (i.cards ?? []).some((c) => c.sched.reps > 0)).length,
        savedDecks: items.length,
        savedNotes: db.items.filter((i) => i.userId === user.id && i.status === "saved" && i.type === "notes").length,
      },
      perDay,
      ratingMix,
      retention: { confident, total },
      workload: { dueToday, overdue, next7Days },
      mastery,
      consistencyDays,
    };
    return json(payload);
  });
}
