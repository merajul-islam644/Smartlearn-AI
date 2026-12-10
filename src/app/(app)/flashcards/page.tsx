import Link from "next/link";
import { BookOpenText, Play } from "lucide-react";
import { readDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { relativeDate } from "@/lib/shared";
import { Badge, Button, EmptyState, ProgressBar, ProgressRing } from "@/components/ui";
import { PageContainer, PageHeader } from "@/components/shell";
import type { LibraryItem } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Flashcards" };

export default async function FlashcardsPage() {
  const user = (await currentUser())!;
  const db = readDb();
  const decks = db.items
    .filter((i) => i.userId === user.id && i.type === "deck" && i.status === "saved")
    .sort((a, b) => (b.lastStudiedAt ?? b.updatedAt).localeCompare(a.lastStudiedAt ?? a.updatedAt));

  const now = Date.now();

  return (
    <PageContainer>
      <PageHeader
        title="Flashcards"
        subtitle="Your saved decks. Study sessions review due cards first, then introduce new ones."
        actions={
          <a href="/create?kind=pdf">
            <Button>
              <BookOpenText size={16} aria-hidden />
              New deck
            </Button>
          </a>
        }
      />

      {decks.length === 0 ? (
        <EmptyState
          icon={<BookOpenText size={20} aria-hidden />}
          title="No decks yet"
          body="Turn a website, PDF, or pasted notes into a flashcard deck. Every card stays editable, and review scheduling keeps the important ones coming back."
          action={
            <a href="/create">
              <Button>Create your first deck</Button>
            </a>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {decks.map((deck) => {
            const cards = deck.cards ?? [];
            const started = cards.filter((c) => c.sched.reps > 0);
            const due = cards.filter(
              (c) => c.sched.reps > 0 && new Date(c.sched.dueAt).getTime() <= now,
            ).length;
            const fresh = cards.filter((c) => c.sched.reps === 0).length;
            const progress = cards.length > 0 ? started.length / cards.length : 0;
            return (
              <Link
                key={deck.id}
                href={`/flashcards/decks/${deck.id}`}
                className="group flex min-w-0 flex-col rounded-card border border-line bg-surface p-5 shadow-card transition-colors hover:border-primary/50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-bold text-ink">{deck.title}</p>
                    <p className="mt-0.5 text-[13px] text-muted">
                      {cards.length} cards
                      {deck.sourceTitle ? ` · ${deck.sourceTitle}` : ""}
                    </p>
                  </div>
                  <ProgressRing value={progress} label={`${deck.title} progress`}>
                    {Math.round(progress * 100)}%
                  </ProgressRing>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {due > 0 && <Badge tone="warning">{due} due</Badge>}
                  {fresh > 0 && <Badge tone="neutral">{fresh} new</Badge>}
                  {deck.favorite && <Badge tone="accent">Favorite</Badge>}
                </div>

                <ProgressBar className="mt-4" value={progress} label={`Cards started: ${started.length} of ${cards.length}`} />

                <div className="mt-3.5 flex items-center justify-between border-t border-line pt-3.5">
                  <span className="text-xs text-muted">
                    {deck.lastStudiedAt ? `Studied ${relativeDate(deck.lastStudiedAt)}` : "Not studied yet"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary">
                    <Play size={13} aria-hidden />
                    Study
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
