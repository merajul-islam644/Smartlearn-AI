"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpenText,
  Check,
  Eye,
  RotateCcw,
  Timer,
  X,
} from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { formatDuration } from "@/lib/shared";
import { Button, cn } from "./ui";
import { ConfirmDialog, useToast } from "./overlays";
import type { Flashcard, LibraryItem, Rating } from "@/lib/types";

/* Full-screen study session (spec §6.7): distraction-free, keyboard-first,
 * ratings only after reveal, honest self-rated labels, per-rating saves. */

const RATINGS: {
  key: Rating;
  label: string;
  hint: string;
  tone: string;
  keyHint: string;
}[] = [
  { key: "again", label: "Again", hint: "Didn’t recall it", tone: "danger", keyHint: "1" },
  { key: "hard", label: "Hard", hint: "Recalled with effort", tone: "warning", keyHint: "2" },
  { key: "good", label: "Good", hint: "Recalled it", tone: "primary", keyHint: "3" },
  { key: "easy", label: "Easy", hint: "Instant recall", tone: "success", keyHint: "4" },
];

export function StudySession({ deck }: { deck: LibraryItem }) {
  const router = useRouter();
  const { push } = useToast();
  const cards = deck.cards ?? [];

  // Session queue: due cards first (most overdue first), then new cards.
  const queue = useMemo(() => {
    const now = Date.now();
    const due = cards
      .filter((c) => c.sched.reps > 0 && new Date(c.sched.dueAt).getTime() <= now)
      .sort((a, b) => a.sched.dueAt.localeCompare(b.sched.dueAt));
    const fresh = cards.filter((c) => c.sched.reps === 0);
    const scheduled = cards.filter(
      (c) => c.sched.reps > 0 && new Date(c.sched.dueAt).getTime() > now,
    );
    return [...due, ...fresh, ...scheduled];
  }, [cards]);

  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [results, setResults] = useState<{ cardId: string; rating: Rating }[]>([]);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [pendingCount, setPendingCount] = useState(0);
  const [overrideQueue, setOverrideQueue] = useState<Flashcard[] | null>(null);
  const activeQueue = overrideQueue ?? queue;

  // Ratings waiting to be persisted — kept in a ref so rapid ratings never
  // read stale state (a state-based queue silently dropped batches).
  const pendingRef = useRef<{ cardId: string; rating: Rating }[]>([]);
  const flushingRef = useRef(false);
  const [finished, setFinished] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [againCount, setAgainCount] = useState(0);
  const difficultRef = useRef<Flashcard[]>([]);

  /* ------------------------------ persistence ------------------------------ */

  const flush = async (alsoLogSession = false) => {
    if (flushingRef.current) return; // one request at a time; rate() re-flushes
    const batch = pendingRef.current.splice(0, pendingRef.current.length);
    if (batch.length === 0 && !alsoLogSession) return;
    flushingRef.current = true;
    setPendingCount(pendingRef.current.length);
    try {
      await api.post("/api/study", {
        itemId: deck.id,
        results: batch,
        sessionSeconds: alsoLogSession ? Math.max(1, Math.round((Date.now() - startedAt) / 1000)) : undefined,
      });
    } catch {
      // Preserve input on failure (spec §8.7): put the ratings back so the
      // next flush retries them.
      pendingRef.current = [...batch, ...pendingRef.current];
      push("error", "Progress wasn’t saved", "Your ratings are kept and will retry with the next one.");
    } finally {
      flushingRef.current = false;
      setPendingCount(pendingRef.current.length);
      // If ratings arrived while this request was in flight, send them now.
      if (pendingRef.current.length > 0) void flush();
    }
  };

  const rate = (rating: Rating, card: Flashcard) => {
    setResults((r) => [...r, { cardId: card.id, rating }]);
    pendingRef.current.push({ cardId: card.id, rating });
    setPendingCount(pendingRef.current.length);
    if (rating === "again") setAgainCount((n) => n + 1);
    if (rating === "again" || rating === "hard") {
      difficultRef.current.push(card);
    }
    if (index + 1 >= activeQueue.length) {
      setFinished(true);
      // Wait out any in-flight flush so the queued ratings plus the session
      // log go out in one final request.
      const finalFlush = async () => {
        while (flushingRef.current) await new Promise((r) => setTimeout(r, 100));
        await flush(true);
      };
      void finalFlush();
    } else {
      void flush();
      setRevealed(false);
      setIndex((i) => i + 1);
    }
  };

  const exitSession = async (keepProgress: boolean) => {
    const spent = Date.now() - startedAt;
    if (keepProgress) {
      if (pendingRef.current.length > 0 || spent >= 5000) {
        // wait for any in-flight flush, then send everything remaining
        while (flushingRef.current) await new Promise((r) => setTimeout(r, 100));
        await flush(true);
      }
      router.push(`/flashcards/decks/${deck.id}`);
    } else {
      pendingRef.current = [];
      setPendingCount(0);
      router.push(`/flashcards/decks/${deck.id}`);
    }
  };

  /* ------------------------------- shortcuts ------------------------------- */

  const current = activeQueue[index] as Flashcard | undefined;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exitOpen) return;
      if (e.key === "Escape") {
        setExitOpen(true);
        return;
      }
      if (!current) return;
      if (!revealed && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setRevealed(true);
        return;
      }
      if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        const r = RATINGS[Number(e.key) - 1];
        if (r) rate(r.key, current);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  /* ------------------------------- completion ------------------------------- */

  if (finished || !current) {
    const minutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
    const againCards = difficultRef.current.length;
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-5 py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-soft text-success" aria-hidden>
          <Check size={28} />
        </span>
        <h1 className="mt-5 text-[26px] font-bold tracking-tight text-ink">Session complete</h1>
        <p className="mt-1.5 text-sm text-muted">“{deck.title}”</p>

        <dl className="mt-8 grid w-full grid-cols-3 gap-3">
          <Stat label="Cards reviewed" value={String(results.length)} />
          <Stat label="Time spent" value={formatDuration((Date.now() - startedAt) / 1000)} />
          <Stat label="To review again" value={String(againCards)} tone={againCards > 0 ? "danger" : "success"} />
        </dl>

        <div className="mt-4 w-full rounded-card border border-line bg-surface p-4 text-left">
          <p className="text-[13px] font-bold text-ink">Recall summary (self-rated)</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            Based on your own ratings — not an objectively measured score.
          </p>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {RATINGS.map((r) => (
              <div key={r.key} className="rounded-[9px] border border-line bg-surface-2/60 px-2 py-2 text-center">
                <p className={cn("text-[15px] font-bold", toneText(r.tone))}>
                  {results.filter((x) => x.rating === r.key).length}
                </p>
                <p className="text-[11px] font-medium text-muted">{r.label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-7 flex w-full flex-col gap-2 sm:flex-row">
          {againCards > 0 && (
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => {
                const difficult = [...difficultRef.current];
                difficultRef.current = [];
                setOverrideQueue(difficult);
                setResults([]);
                pendingRef.current = [];
                setPendingCount(0);
                setAgainCount(0);
                setStartedAt(Date.now());
                setIndex(0);
                setRevealed(false);
                setFinished(false);
              }}
            >
              <RotateCcw size={15} aria-hidden />
              Review difficult cards ({againCards})
            </Button>
          )}
          <Link href={`/flashcards/decks/${deck.id}`} className={againCards > 0 ? "flex-1" : "w-full"}>
            <Button variant={againCards > 0 ? "primary" : "primary"} className="w-full">
              <BookOpenText size={15} aria-hidden />
              Back to deck
            </Button>
          </Link>
        </div>
        <p className="mt-4 text-xs text-faint">Reviewed cards return automatically when they’re due.</p>
      </div>
    );
  }

  /* -------------------------------- session -------------------------------- */

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {/* Slim header */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4 sm:px-6">
        <button
          type="button"
          onClick={() => setExitOpen(true)}
          aria-label="Exit study session"
          className="flex h-9 w-9 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <X size={18} aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink">{deck.title}</p>
          <p className="text-xs text-muted">
            Card {index + 1} of {activeQueue.length}
          </p>
        </div>
        <div className="hidden items-center gap-1.5 text-xs font-medium text-muted sm:flex">
          <Timer size={13} aria-hidden />
          <Elapsed since={startedAt} />
        </div>
      </header>

      {/* Progress */}
      <div className="h-1 w-full shrink-0 bg-surface-2">
        <div
          className="h-full bg-primary transition-[width] duration-300"
          style={{ width: `${(index / activeQueue.length) * 100}%` }}
          role="progressbar"
          aria-valuenow={index}
          aria-valuemin={0}
          aria-valuemax={activeQueue.length}
          aria-label="Session progress"
        />
      </div>

      {/* Card */}
      <main className="flip-scene mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-6 sm:px-6">
        <div
          key={current.id}
          className={cn("flip-inner rise-in", revealed && "is-flipped")}
          onClick={() => !revealed && setRevealed(true)}
          role="button"
          tabIndex={0}
          aria-label={revealed ? "Card answer" : "Card question — activate to reveal"}
          onKeyDown={(e) => {
            if (!revealed && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              setRevealed(true);
            }
          }}
        >
          {/* Front */}
          <div
            className={cn(
              "flip-face flex min-h-[300px] flex-col rounded-card border border-line bg-surface p-6 shadow-card sm:min-h-[340px] sm:p-8",
              revealed && "pointer-events-none",
            )}
          >
            <span className="text-[11px] font-bold uppercase tracking-wide text-faint">Question</span>
            <p className="mt-3 flex-1 text-[19px] font-semibold leading-relaxed text-ink sm:text-[22px]">
              {current.front}
            </p>
            {current.sourceReference && (
              <p className="mt-3 text-xs text-faint">Source: {current.sourceReference}</p>
            )}
          </div>

          {/* Back — rendered over the front when flipped */}
          {revealed && (
            <div className="absolute inset-0 flex flex-col rounded-card border border-primary/50 bg-surface p-6 shadow-card sm:p-8 rise-in" role="presentation">
              <span className="text-[11px] font-bold uppercase tracking-wide text-accent">Answer</span>
              <p className="mt-3 flex-1 text-[17px] leading-relaxed text-ink sm:text-[19px]">{current.back}</p>
              {current.sourceReference && (
                <p className="mt-3 text-xs text-faint">Source: {current.sourceReference}</p>
              )}
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="mt-6">
          {!revealed ? (
            <Button size="lg" className="w-full" onClick={() => setRevealed(true)}>
              <Eye size={17} aria-hidden />
              Reveal answer
              <kbd className="ml-1 rounded-md border border-white/25 px-1.5 py-0.5 font-mono text-[11px] font-normal">Space</kbd>
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {RATINGS.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => rate(r.key, current)}
                  className={cn(
                    "flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-[10px] border px-2 py-2.5 font-semibold text-[13.5px] transition-colors",
                    r.tone === "danger" && "border-danger/40 text-danger hover:bg-danger-soft",
                    r.tone === "warning" && "border-warning/40 text-warning hover:bg-warning-soft",
                    r.tone === "primary" && "border-primary/40 text-primary hover:bg-primary-soft",
                    r.tone === "success" && "border-success/40 text-success hover:bg-success-soft",
                  )}
                >
                  <span>{r.label}</span>
                  <span className="text-[11px] font-normal text-muted">{r.hint}</span>
                </button>
              ))}
            </div>
          )}
          <p className="mt-3 hidden text-center text-xs text-faint sm:block">
            Keyboard: <Kbd>Space</Kbd> reveal · <Kbd>1–4</Kbd> rate · <Kbd>Esc</Kbd> exit
          </p>
        </div>
      </main>

      <ConfirmDialog
        open={exitOpen}
        onClose={() => setExitOpen(false)}
        onConfirm={() => void exitSession(true)}
        title="End this session?"
        message={
          results.length > 0
            ? `Your ${results.length + pendingCount} rating${results.length === 1 ? "" : "s"} so far will be saved, and you’ll return to the deck.`
            : "You haven’t rated any cards yet. Time spent will be saved."
        }
        confirmLabel="Save & exit"
        danger={false}
      />
    </div>
  );
}

/* --------------------------------- bits --------------------------------- */

function Stat({ label, value, tone = "neutral" }: { label: string; value: string; tone?: "neutral" | "danger" | "success" }) {
  return (
    <div className="rounded-card border border-line bg-surface p-3.5">
      <dd className={cn("text-[22px] font-bold leading-7", tone === "danger" && "text-danger", tone === "success" && "text-success", tone === "neutral" && "text-ink")}>
        {value}
      </dd>
      <dt className="mt-0.5 text-xs font-medium text-muted">{label}</dt>
    </div>
  );
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span suppressHydrationWarning>{formatDuration((now - since) / 1000)}</span>;
}

function Kbd({ children }: { children: string }) {
  return <kbd className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">{children}</kbd>;
}

function toneText(tone: string): string {
  return tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : "text-primary";
}
