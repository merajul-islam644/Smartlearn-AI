import { BookOpenText, Timer, TrendingUp, CalendarCheck } from "lucide-react";
import { readDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { formatDuration } from "@/lib/shared";
import { EmptyState, StatCard } from "@/components/ui";
import { PageContainer, PageHeader } from "@/components/shell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Progress" };

const DAY_MS = 86_400_000;

export default async function ProgressPage() {
  const user = (await currentUser())!;
  const db = readDb();
  const reviews = db.reviews.filter((r) => r.userId === user.id);
  const sessions = db.studySessions.filter((s) => s.userId === user.id);
  const decks = db.items.filter((i) => i.userId === user.id && i.status === "saved" && i.type === "deck");
  const cards = decks.flatMap((d) => d.cards ?? []);

  const totalSeconds = sessions.reduce((n, s) => n + s.seconds, 0);
  const consistencyDays = new Set(reviews.map((r) => r.reviewedAt.slice(0, 10))).size;

  const mix = { again: 0, hard: 0, good: 0, easy: 0 };
  for (const r of reviews) mix[r.rating]++;

  const mastery = { new: 0, learning: 0, review: 0, mastered: 0 };
  for (const c of cards) mastery[c.status]++;

  // Next 7 days workload
  const now = Date.now();
  const dayStart = new Date().setHours(0, 0, 0, 0);
  let dueToday = 0, overdue = 0;
  const next7 = [0, 0, 0, 0, 0, 0, 0];
  for (const c of cards) {
    if (c.sched.reps === 0) continue;
    const due = new Date(c.sched.dueAt).getTime();
    if (due <= now) {
      if (due < dayStart) overdue++;
      else dueToday++;
    } else {
      const daysOut = Math.floor((due - dayStart) / DAY_MS);
      if (daysOut >= 0 && daysOut < 7) next7[daysOut]++;
    }
  }

  const hasData = reviews.length > 0 || sessions.length > 0;

  // 30-day review bars
  const byDay = new Map<string, number>();
  for (const r of reviews) byDay.set(r.reviewedAt.slice(0, 10), (byDay.get(r.reviewedAt.slice(0, 10)) ?? 0) + 1);
  const days: { label: string; count: number; date: string }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * DAY_MS);
    const k = d.toISOString().slice(0, 10);
    days.push({
      label: d.toLocaleDateString(undefined, { day: "numeric" }),
      count: byDay.get(k) ?? 0,
      date: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    });
  }
  const maxDay = Math.max(1, ...days.map((d) => d.count));
  const maxLoad = Math.max(1, dueToday + overdue, ...next7);
  const totalCards = Math.max(1, cards.length);

  return (
    <PageContainer>
      <PageHeader title="Progress" subtitle="Learning activity, recall quality, and upcoming review workload." />

      {!hasData ? (
        <EmptyState
          icon={<TrendingUp size={20} aria-hidden />}
          title="No learning data yet"
          body="Study a deck and your activity, recall ratings, and review schedule will appear here. Everything is based on what you actually did — nothing is estimated."
          action={
            <a href="/flashcards">
              <EmptyAction />
            </a>
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          {/* Overview metrics */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Study sessions" value={sessions.length} icon={<CalendarCheck size={16} aria-hidden />} sub="All time" />
            <StatCard label="Time spent learning" value={formatDuration(totalSeconds)} icon={<Timer size={16} aria-hidden />} sub="Time is not quality — see recall below" />
            <StatCard label="Cards reviewed" value={reviews.length} icon={<BookOpenText size={16} aria-hidden />} sub="Ratings recorded" />
            <StatCard label="Study consistency" value={`${consistencyDays} day${consistencyDays === 1 ? "" : "s"}`} icon={<TrendingUp size={16} aria-hidden />} sub="Days with at least one review" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* 30-day activity */}
            <section className="rounded-card border border-line bg-surface p-5 shadow-card" aria-labelledby="activity-heading">
              <h2 id="activity-heading" className="text-[15px] font-bold text-ink">Cards reviewed per day</h2>
              <p className="mt-0.5 text-xs text-muted">Last 30 days · a bar = one day’s review count</p>
              <div className="mt-5 flex h-36 items-end gap-[3px]" role="img" aria-label={`Cards reviewed per day over the last 30 days, peak ${maxDay} in a day`}>
                {days.map((d, i) => (
                  <div
                    key={i}
                    className={`group relative flex-1 rounded-t-[2px] transition-colors ${d.count > 0 ? "bg-primary/75 hover:bg-primary" : "bg-line"}`}
                    style={{ height: d.count > 0 ? `${Math.max(6, (d.count / maxDay) * 100)}%` : "3px" }}
                    title={`${d.date}: ${d.count} card${d.count === 1 ? "" : "s"}`}
                  />
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-faint">
                <span>{days[0]?.date}</span>
                <span>{days[days.length - 1]?.date}</span>
              </div>
            </section>

            {/* Review workload */}
            <section className="rounded-card border border-line bg-surface p-5 shadow-card" aria-labelledby="workload-heading">
              <h2 id="workload-heading" className="text-[15px] font-bold text-ink">Review workload — next 7 days</h2>
              <p className="mt-0.5 text-xs text-muted">Cards scheduled to come due, from spaced repetition</p>
              <div className="mt-5 flex h-36 items-end gap-2.5" role="img" aria-label={`Due today: ${dueToday + overdue}, then ${next7.join(", ")} over the next days`}>
                <Bar label={overdue > 0 ? `Today+${overdue} late` : "Today"} value={dueToday + overdue} max={maxLoad} highlight />
                {next7.map((v, i) => (
                  <Bar
                    key={i}
                    label={
                      i === 0
                        ? "Tomorrow"
                        : new Date(now + (i + 1) * DAY_MS).toLocaleDateString(undefined, { weekday: "short" })
                    }
                    value={v}
                    max={maxLoad}
                  />
                ))}
              </div>
            </section>

            {/* Mastery */}
            <section className="rounded-card border border-line bg-surface p-5 shadow-card" aria-labelledby="mastery-heading">
              <h2 id="mastery-heading" className="text-[15px] font-bold text-ink">Card mastery across saved decks</h2>
              <p className="mt-0.5 text-xs text-muted">Where your {cards.length} cards stand right now</p>
              <div className="mt-5 flex h-3.5 w-full overflow-hidden rounded-full" role="img" aria-label={`Mastery: ${mastery.new} new, ${mastery.learning} learning, ${mastery.review} in review, ${mastery.mastered} mastered`}>
                <Seg value={mastery.new} total={totalCards} className="bg-[var(--faint)]" />
                <Seg value={mastery.learning} total={totalCards} className="bg-warning" />
                <Seg value={mastery.review} total={totalCards} className="bg-primary" />
                <Seg value={mastery.mastered} total={totalCards} className="bg-success" />
              </div>
              <ul className="mt-4 grid grid-cols-2 gap-2 text-[13px]">
                <Legend color="var(--faint)" label="New" value={mastery.new} />
                <Legend color="var(--warning)" label="Learning" value={mastery.learning} />
                <Legend color="var(--primary)" label="In review" value={mastery.review} />
                <Legend color="var(--success)" label="Mastered" value={mastery.mastered} />
              </ul>
            </section>

            {/* Recall mix */}
            <section className="rounded-card border border-line bg-surface p-5 shadow-card" aria-labelledby="recall-heading">
              <h2 id="recall-heading" className="text-[15px] font-bold text-ink">Recall quality</h2>
              <p className="mt-0.5 text-xs text-muted">All-time ratings · self-rated, not an objective score</p>
              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {([
                  ["Again", mix.again, "text-danger", "Didn’t recall"],
                  ["Hard", mix.hard, "text-warning", "With effort"],
                  ["Good", mix.good, "text-primary", "Recalled"],
                  ["Easy", mix.easy, "text-success", "Instant"],
                ] as const).map(([label, count, tone, meaning]) => (
                  <div key={label} className="rounded-[10px] border border-line bg-surface-2/50 px-3 py-3">
                    <p className={`text-[20px] font-bold leading-6 ${tone}`}>{count}</p>
                    <p className="mt-0.5 text-[13px] font-semibold text-ink">{label}</p>
                    <p className="text-[11.5px] text-muted">{meaning}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                Ratings drive each card’s next review date. Frequent “Again” ratings mark a card for more
                frequent practice — that’s the point, not a failure.
              </p>
            </section>
          </div>
        </div>
      )}
    </PageContainer>
  );
}

function EmptyAction() {
  return (
    <span className="inline-flex h-10 items-center rounded-[9px] bg-primary px-4 text-sm font-semibold text-white">
      Go to flashcards
    </span>
  );
}

function Bar({ label, value, max, highlight }: { label: string; value: number; max: number; highlight?: boolean }) {
  return (
    <div className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
      <span className="text-[11px] font-semibold text-muted">{value}</span>
      <div
        className={`w-full rounded-t-[4px] ${highlight ? "bg-warning" : "bg-primary/75"}`}
        style={{ height: `${Math.max(3, (value / max) * 78)}%` }}
        title={`${label}: ${value} card${value === 1 ? "" : "s"}`}
      />
      <span className="max-w-full truncate text-[11px] text-faint">{label}</span>
    </div>
  );
}

function Seg({ value, total, className }: { value: number; total: number; className: string }) {
  const pct = (value / total) * 100;
  return pct > 0 ? <div className={className} style={{ width: `${pct}%` }} /> : null;
}

function Legend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <li className="flex items-center gap-2">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden />
      <span className="text-muted">{label}</span>
      <span className="ml-auto font-bold text-ink">{value}</span>
    </li>
  );
}
