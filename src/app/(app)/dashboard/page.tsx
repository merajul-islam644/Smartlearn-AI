import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenText,
  CalendarClock,
  FileText,
  Globe,
  Play,
  Plus,
  Sparkles,
  Timer,
  Type,
} from "lucide-react";
import { readDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { formatDuration, relativeDate } from "@/lib/shared";
import { Badge, Button, EmptyState, ProgressBar, ProgressRing, StatCard } from "@/components/ui";
import { PageContainer, PageHeader } from "@/components/shell";
import type { LibraryItem } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

const DAY_MS = 86_400_000;

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Burning the midnight oil";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function deckProgress(item: LibraryItem): number {
  const cards = item.cards ?? [];
  if (cards.length === 0) return 0;
  const started = cards.filter((c) => c.sched.reps > 0).length;
  return started / cards.length;
}

function deckCounts(item: LibraryItem) {
  const cards = item.cards ?? [];
  const now = Date.now();
  const due = cards.filter((c) => new Date(c.sched.dueAt).getTime() <= now && c.sched.reps > 0).length;
  const fresh = cards.filter((c) => c.sched.reps === 0).length;
  return { total: cards.length, due, fresh };
}

export default async function DashboardPage() {
  const user = (await currentUser())!;
  const db = readDb();
  const items = db.items.filter((i) => i.userId === user.id && i.status === "saved");
  const decks = items.filter((i) => i.type === "deck");

  // Continue learning: most recently touched deck or notes
  const continueItem = [...items]
    .filter((i) => i.type === "deck" ? (i.cards?.length ?? 0) > 0 : true)
    .sort((a, b) => (b.lastStudiedAt ?? b.updatedAt).localeCompare(a.lastStudiedAt ?? a.updatedAt))[0];

  // This week's stats
  const weekAgo = Date.now() - 7 * DAY_MS;
  const weekSessions = db.studySessions.filter(
    (s) => s.userId === user.id && new Date(s.endedAt).getTime() >= weekAgo,
  );
  const weekMinutes = Math.round(weekSessions.reduce((n, s) => n + s.seconds, 0) / 60);
  const weekReviews = db.reviews.filter(
    (r) => r.userId === user.id && new Date(r.reviewedAt).getTime() >= weekAgo,
  ).length;

  // Review workload across saved decks
  const now = Date.now();
  let dueToday = 0, overdue = 0, upcoming7 = 0;
  const dayStart = new Date().setHours(0, 0, 0, 0);
  for (const d of decks) {
    for (const c of d.cards ?? []) {
      if (c.sched.reps === 0) continue;
      const due = new Date(c.sched.dueAt).getTime();
      if (due <= now) {
        if (due < dayStart) overdue++;
        else dueToday++;
      } else if (due <= now + 7 * DAY_MS) upcoming7++;
    }
  }

  const recent = [...items]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5);

  const isEmpty = items.length === 0;

  const quickActions = [
    { href: "/create?kind=website", label: "Website URL", desc: "Turn an article into cards", icon: Globe },
    { href: "/create?kind=pdf", label: "Upload PDF", desc: "Chapters, slides, papers", icon: FileText },
    { href: "/create?kind=text", label: "Paste text", desc: "Notes and transcripts", icon: Type },
    { href: "/create?kind=topic", label: "Start with a topic", desc: "Needs an AI provider", icon: Sparkles },
  ];

  return (
    <PageContainer>
      <PageHeader
        title={`${greeting()}, ${user.name.split(" ")[0]}`}
        subtitle="Ready to make progress today?"
        actions={
          <Link href="/create">
            <Button size="lg">
              <Plus size={17} aria-hidden />
              Create learning material
            </Button>
          </Link>
        }
      />

      {isEmpty ? (
        <div className="flex flex-col gap-6">
          <EmptyState
            icon={<BookOpenText size={20} aria-hidden />}
            title="Welcome to SmartLearn AI"
            body="Add your first learning material — a website, a PDF, or pasted notes — and SmartLearn will turn it into flashcards and structured notes you can study right away."
            action={
              <Link href="/create">
                <Button>
                  <Plus size={16} aria-hidden />
                  Add your first source
                </Button>
              </Link>
            }
          />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {quickActions.map((qa) => (
              <Link
                key={qa.href}
                href={qa.href}
                className="group rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:border-primary/50"
              >
                <qa.icon size={18} className="text-primary" aria-hidden />
                <p className="mt-2.5 text-sm font-semibold text-ink">{qa.label}</p>
                <p className="mt-0.5 text-xs text-muted">{qa.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Continue learning */}
          <section aria-labelledby="continue-heading">
            <h2 id="continue-heading" className="mb-3 text-[17px] font-bold text-ink">
              Continue learning
            </h2>
            {continueItem ? (
              <Link
                href={continueItem.type === "deck" ? `/flashcards/decks/${continueItem.id}` : `/library/items/${continueItem.id}`}
                className="group flex flex-col gap-5 rounded-card border border-line bg-surface p-5 shadow-card transition-colors hover:border-primary/50 sm:flex-row sm:items-center"
              >
                {continueItem.type === "deck" ? (
                  <ProgressRing value={deckProgress(continueItem)} size={56} stroke={5} label="Deck progress">
                    {Math.round(deckProgress(continueItem) * 100)}%
                  </ProgressRing>
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-accent-soft text-accent" aria-hidden>
                    <FileText size={24} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[15px] font-bold text-ink">{continueItem.title}</p>
                    <Badge tone={continueItem.type === "deck" ? "primary" : "accent"}>
                      {continueItem.type === "deck" ? "Flashcards" : "Notes"}
                    </Badge>
                    {continueItem.type === "deck" && deckCounts(continueItem).due > 0 && (
                      <Badge tone="warning">{deckCounts(continueItem).due} due</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-[13px] text-muted">
                    {continueItem.type === "deck"
                      ? `${deckCounts(continueItem).total} cards · last studied ${continueItem.lastStudiedAt ? relativeDate(continueItem.lastStudiedAt) : "never"}`
                      : `Notes · updated ${relativeDate(continueItem.updatedAt)}`}
                  </p>
                  {continueItem.type === "deck" && (
                    <ProgressBar className="mt-2.5 max-w-sm" value={deckProgress(continueItem)} label="Cards started" />
                  )}
                </div>
                <span className="flex items-center gap-1.5 text-sm font-semibold text-primary">
                  <Play size={15} aria-hidden />
                  {continueItem.type === "deck" ? "Study now" : "Open notes"}
                  <ArrowUpRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </Link>
            ) : (
              <EmptyState
                icon={<BookOpenText size={20} aria-hidden />}
                title="Nothing to continue yet"
                body="Generate a flashcard deck from one of your sources and it will appear here."
              />
            )}
          </section>

          {/* Quick create */}
          <section aria-labelledby="quick-create-heading">
            <h2 id="quick-create-heading" className="mb-3 text-[17px] font-bold text-ink">
              Quick create
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {quickActions.map((qa) => (
                <Link
                  key={qa.href}
                  href={qa.href}
                  className="group rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:border-primary/50"
                >
                  <qa.icon size={18} className="text-primary" aria-hidden />
                  <p className="mt-2.5 text-sm font-semibold text-ink">{qa.label}</p>
                  <p className="mt-0.5 text-xs text-muted">{qa.desc}</p>
                </Link>
              ))}
            </div>
          </section>

          {/* Overview */}
          <section aria-labelledby="overview-heading">
            <h2 id="overview-heading" className="mb-3 text-[17px] font-bold text-ink">
              Your learning overview
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Study time this week" value={weekMinutes > 0 ? `${weekMinutes} min` : "0 min"} icon={<Timer size={16} aria-hidden />} sub="Across all sessions" />
              <StatCard label="Cards reviewed" value={weekReviews} icon={<BookOpenText size={16} aria-hidden />} sub="This week" />
              <StatCard label="Quiz accuracy" value="—" icon={<BookOpenText size={16} aria-hidden />} sub="Quizzes arrive in v1.1" />
              <StatCard label="Active plans" value="—" icon={<CalendarClock size={16} aria-hidden />} sub="Plans arrive in v1.2" />
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Upcoming reviews */}
            <section aria-labelledby="reviews-heading" className="min-w-0">
              <h2 id="reviews-heading" className="mb-3 text-[17px] font-bold text-ink">
                Upcoming reviews
              </h2>
              <div className="rounded-card border border-line bg-surface p-5 shadow-card">
                {dueToday + overdue === 0 ? (
                  <p className="text-sm leading-relaxed text-muted">
                    {upcoming7 > 0
                      ? `Nothing is due right now. ${upcoming7} card${upcoming7 === 1 ? "" : "s"} come due in the next 7 days.`
                      : "Nothing scheduled yet. Study a deck and reviewed cards will reappear here when they’re due."}
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {overdue > 0 && (
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-danger">Overdue</p>
                          <p className="text-xs text-muted">{overdue} card{overdue === 1 ? "" : "s"} past their review date</p>
                        </div>
                        <Badge tone="danger">{overdue}</Badge>
                      </div>
                    )}
                    {dueToday > 0 && (
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-ink">Due today</p>
                          <p className="text-xs text-muted">{dueToday} card{dueToday === 1 ? "" : "s"} ready for review</p>
                        </div>
                        <Badge tone="warning">{dueToday}</Badge>
                      </div>
                    )}
                  </div>
                )}
                {decks.some((d) => deckCounts(d).due > 0 || deckCounts(d).fresh > 0) && (
                  <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
                    {decks
                      .filter((d) => deckCounts(d).due + deckCounts(d).fresh > 0)
                      .slice(0, 3)
                      .map((d) => (
                        <Link
                          key={d.id}
                          href={`/flashcards/decks/${d.id}`}
                          className="flex items-center justify-between gap-3 rounded-[9px] px-2 py-1.5 text-sm transition-colors hover:bg-surface-2"
                        >
                          <span className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-ink">{d.title}</p>
                          </span>
                          <span className="shrink-0 text-xs font-semibold text-muted">
                            {deckCounts(d).due > 0 ? `${deckCounts(d).due} due` : `${deckCounts(d).fresh} new`}
                          </span>
                        </Link>
                      ))}
                  </div>
                )}
              </div>
            </section>

            {/* Recent activity */}
            <section aria-labelledby="recent-heading" className="min-w-0">
              <h2 id="recent-heading" className="mb-3 text-[17px] font-bold text-ink">
                Recent activity
              </h2>
              <div className="rounded-card border border-line bg-surface shadow-card">
                {recent.length === 0 ? (
                  <p className="p-5 text-sm text-muted">Saved decks, notes, and sources will show up here.</p>
                ) : (
                  recent.map((item) => (
                    <Link
                      key={item.id}
                      href={item.type === "deck" ? `/flashcards/decks/${item.id}` : `/library/items/${item.id}`}
                      className="flex items-center gap-3.5 border-b border-line px-5 py-3.5 transition-colors last:border-0 hover:bg-surface-2"
                    >
                      <span
                        className={
                          item.type === "deck"
                            ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
                            : "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"
                        }
                        aria-hidden
                      >
                        {item.type === "deck" ? <BookOpenText size={15} /> : <FileText size={15} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{item.title}</p>
                        <p className="text-xs text-muted">
                          {item.type === "deck" ? `${item.cards?.length ?? 0} cards` : "Notes"} · updated {relativeDate(item.updatedAt)}
                        </p>
                      </div>
                      <ArrowUpRight size={15} className="shrink-0 text-faint" aria-hidden />
                    </Link>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
