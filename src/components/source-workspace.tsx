"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  CircleSlash,
  Eye,
  FileText,
  Globe,
  Loader2,
  Pencil,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  Type,
  XCircle,
} from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { formatWords, relativeDate } from "@/lib/shared";
import {
  Badge,
  Button,
  Checkbox,
  Field,
  Select,
  Spinner,
  TextInput,
  cn,
} from "@/components/ui";
import { Breadcrumbs, PageContainer } from "@/components/shell";
import { Dialog } from "@/components/overlays";
import { useToast } from "@/components/overlays";
import type { GenerateConfig, Source, SourceSection, SourceStatus } from "@/lib/types";

const STAGES: { key: SourceStatus; label: string; desc: string }[] = [
  { key: "queued", label: "Source received", desc: "Your material is in the queue." },
  { key: "extracting", label: "Extracting content", desc: "Reading the source and pulling out the text." },
  { key: "structuring", label: "Structuring topics", desc: "Detecting sections and headings." },
  { key: "ready", label: "Preparing learning material", desc: "Getting the outline ready for review." },
];

export function SourceWorkspace({ sourceId }: { sourceId: string }) {
  const router = useRouter();
  const { push } = useToast();
  const [source, setSource] = useState<Source | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ source: Source }>(`/api/sources/${sourceId}`);
      setSource(data.source);
      setLoadError(null);
      return data.source;
    } catch (err) {
      setLoadError(err instanceof RequestFailed ? err.message : "Couldn’t load this source.");
      return null;
    }
  }, [sourceId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll while processing (spec §8.13: resilient to navigation/refresh —
  // status lives on the server, so returning to this page always shows it).
  const processing =
    source != null &&
    ["queued", "extracting", "structuring"].includes(source.processingStatus);
  useEffect(() => {
    if (!processing) {
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }
    pollRef.current = setInterval(() => void load(), 1500);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [processing, load]);

  // Announce completion to assistive tech (spec §10).
  const [announce, setAnnounce] = useState("");
  const prevStatus = useRef<SourceStatus | null>(null);
  useEffect(() => {
    if (!source) return;
    if (prevStatus.current && source.processingStatus !== prevStatus.current) {
      if (source.processingStatus === "ready") setAnnounce("Processing complete. The source is ready to review below.");
      if (source.processingStatus === "failed") setAnnounce("Processing failed. Error details are shown below.");
    }
    prevStatus.current = source.processingStatus;
  }, [source]);

  const cancel = async () => {
    try {
      await api.patch(`/api/sources/${sourceId}`, { action: "cancel" });
      push("info", "Processing cancelled");
      void load();
    } catch {
      push("error", "Couldn’t cancel", "It may have already finished.");
    }
  };

  const retry = async () => {
    try {
      await api.post(`/api/sources/${sourceId}`);
      push("info", "Retrying…");
      void load();
    } catch {
      push("error", "Couldn’t start the retry", "Try refreshing the page.");
    }
  };

  if (loadError) {
    return (
      <PageContainer>
        <div role="alert" className="rounded-card border border-line bg-surface p-8 text-center">
          <TriangleAlert className="mx-auto text-danger" size={22} aria-hidden />
          <p className="mt-3 font-semibold text-ink">{loadError}</p>
          <Link href="/library" className="mt-3 inline-block text-sm font-semibold text-primary hover:underline">
            Back to library
          </Link>
        </div>
      </PageContainer>
    );
  }

  if (!source) {
    return (
      <PageContainer>
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted">
          <Spinner />
          Loading source…
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer width="narrow">
      <div aria-live="polite" className="sr-only">{announce}</div>
      <Breadcrumbs trail={[{ label: "My Library", href: "/library" }, { label: "Sources" }, { label: source.title }]} />

      {processing || source.processingStatus === "cancelled" ? (
        <ProcessingView source={source} onCancel={cancel} onRetry={retry} />
      ) : source.processingStatus === "failed" ? (
        <FailedView source={source} onRetry={retry} />
      ) : (
        <ReadyView source={source} onSourceChange={setSource} onGenerated={(itemId) => router.push(`/library/items/${itemId}`)} pushToast={push} />
      )}
    </PageContainer>
  );
}

/* --------------------------- processing view --------------------------- */

function ProcessingView({ source, onCancel, onRetry }: { source: Source; onCancel: () => void; onRetry: () => void }) {
  const activeIndex = STAGES.findIndex((s) => s.key === source.processingStatus);
  const cancelled = source.processingStatus === "cancelled";

  return (
    <div className="rounded-card border border-line bg-surface p-6 shadow-card sm:p-8">
      <div className="flex items-start gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary" aria-hidden>
          {source.type === "website" ? <Globe size={19} /> : source.type === "pdf" ? <FileText size={19} /> : <Type size={19} />}
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-bold leading-snug text-ink">{source.title}</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {source.type === "website" ? source.originalUrl : source.fileName ?? "Pasted text"}
          </p>
        </div>
      </div>

      {cancelled ? (
        <div className="mt-8 rounded-[10px] border border-warning/30 bg-warning-soft p-5">
          <p className="flex items-center gap-2 text-sm font-bold text-warning">
            <CircleSlash size={16} aria-hidden /> Processing was cancelled
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-warning/90">
            Nothing was extracted. You can start again, or go back and pick a different source.
          </p>
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={onRetry}>
              <RotateCcw size={14} aria-hidden /> Process again
            </Button>
            <Link href="/create"><Button size="sm" variant="secondary">New source</Button></Link>
          </div>
        </div>
      ) : (
        <ol className="mt-8 flex flex-col gap-0" aria-label="Processing progress">
          {STAGES.map((stage, i) => {
            const done = i < activeIndex;
            const active = i === activeIndex;
            const pending = i > activeIndex;
            return (
              <li key={stage.key} className="relative flex gap-4 pb-7 last:pb-0">
                {i < STAGES.length - 1 && (
                  <span
                    aria-hidden
                    className={cn("absolute left-[13px] top-7 h-full w-0.5", done ? "bg-success" : "bg-line")}
                  />
                )}
                <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2">
                  {done && <CheckCircle2 size={26} className="rounded-full bg-surface text-success" aria-label="Done" />}
                  {active && <Loader2 size={26} className="rounded-full bg-surface text-primary animate-spin" aria-label="In progress" />}
                  {pending && <span className="h-[22px] w-[22px] rounded-full border-2 border-line" aria-label="Pending" />}
                </span>
                <div className="pt-0.5">
                  <p className={cn("text-sm font-semibold", done || active ? "text-ink" : "text-faint")}>{stage.label}</p>
                  <p className={cn("mt-0.5 text-[13px]", done || active ? "text-muted" : "text-faint")}>{stage.desc}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {!cancelled && (
        <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
          <p className="text-[13px] leading-snug text-muted">
            Processing continues even if you leave this page — you’ll get a notification when it’s done.
          </p>
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel processing
          </Button>
        </div>
      )}
    </div>
  );
}

/* ----------------------------- failed view ----------------------------- */

function FailedView({ source, onRetry }: { source: Source; onRetry: () => void }) {
  return (
    <div className="rounded-card border border-line bg-surface p-6 shadow-card sm:p-8">
      <div className="flex items-start gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger" aria-hidden>
          <XCircle size={20} />
        </span>
        <div>
          <h1 className="text-lg font-bold text-ink">Processing failed</h1>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">{source.error?.message}</p>
          {source.error?.hint && (
            <p className="mt-3 max-w-xl rounded-[9px] border border-line bg-surface-2 px-3.5 py-2.5 text-[13px] leading-relaxed text-muted">
              {source.error.hint}
            </p>
          )}
          <p className="mt-2 text-xs text-faint">Error code: {source.error?.code}</p>
          <div className="mt-5 flex gap-2">
            <Button onClick={onRetry}>
              <RotateCcw size={15} aria-hidden />
              Retry processing
            </Button>
            <Link href="/create">
              <Button variant="secondary">Try a different source</Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ ready view ------------------------------ */

type PushToast = ReturnType<typeof useToast>["push"];

function ReadyView({
  source,
  onSourceChange,
  onGenerated,
  pushToast,
}: {
  source: Source;
  onSourceChange: (s: Source) => void;
  onGenerated: (itemId: string) => void;
  pushToast: PushToast;
}) {
  const sections = source.sections ?? [];
  const [included, setIncluded] = useState<Set<string>>(
    new Set(source.includedSectionIds ?? sections.map((s) => s.id)),
  );
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(source.title);
  const [preview, setPreview] = useState<SourceSection | null>(null);

  // generation config
  const [output, setOutput] = useState<"deck" | "notes">("deck");
  const [difficulty, setDifficulty] = useState<GenerateConfig["difficulty"]>("match");
  const [amount, setAmount] = useState<GenerateConfig["amount"]>("balanced");
  const [cardCount, setCardCount] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [style, setStyle] = useState<NonNullable<GenerateConfig["style"]>>("qa");
  const [language, setLanguage] = useState("auto");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<{ message: string; hint?: string } | null>(null);

  const includedWords = sections
    .filter((s) => included.has(s.id))
    .reduce((n, s) => n + s.words, 0);

  const toggleSection = async (id: string, on: boolean) => {
    const next = new Set(included);
    if (on) next.add(id);
    else next.delete(id);
    setIncluded(next);
    try {
      await api.patch(`/api/sources/${source.id}`, { includedSectionIds: [...next] });
    } catch {
      pushToast("error", "Couldn’t save your selection", "Reopened the previous selection.");
      setIncluded(new Set(included));
    }
  };

  const rename = async () => {
    const clean = title.trim();
    if (clean.length === 0) return;
    try {
      const res = await api.patch<{ source: Source }>(`/api/sources/${source.id}`, { title: clean });
      onSourceChange(res.source);
      setRenaming(false);
      pushToast("success", "Source renamed");
    } catch (err) {
      pushToast("error", "Couldn’t rename", err instanceof RequestFailed ? err.message : undefined);
    }
  };

  const generate = async () => {
    setGenError(null);
    setGenerating(true);
    try {
      const res = await api.post<{ item: { id: string }; notice?: string }>(`/api/sources/${source.id}/generate`, {
        output,
        difficulty,
        amount,
        cardCount: output === "deck" && cardCount ? Number(cardCount) : undefined,
        style: output === "deck" ? style : undefined,
        language,
      });
      if (res.notice) {
        pushToast("info", "AI provider failed — used offline generator", res.notice);
      } else {
        pushToast("success", "Generated", "Review the draft before saving it to your library.");
      }
      onGenerated(res.item.id);
    } catch (err) {
      setGenerating(false);
      if (err instanceof RequestFailed) setGenError({ message: err.message, hint: err.apiError.hint });
      else setGenError({ message: "Generation failed. Check your connection and try again." });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Source overview */}
      <section className="rounded-card border border-line bg-surface p-6 shadow-card">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="success">
                <CheckCircle2 size={12} aria-hidden /> Processed
              </Badge>
              <Badge tone="neutral">{source.type === "website" ? "Website" : source.type === "pdf" ? "PDF" : source.type === "text" ? "Pasted text" : "Topic"}</Badge>
            </div>
            {renaming ? (
              <div className="mt-3 flex max-w-xl items-center gap-2">
                <TextInput value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Source title" />
                <Button size="sm" onClick={rename}>Save</Button>
                <Button size="sm" variant="ghost" onClick={() => { setRenaming(false); setTitle(source.title); }}>Cancel</Button>
              </div>
            ) : (
              <h1 className="mt-2.5 text-xl font-bold leading-snug text-ink">{source.title}</h1>
            )}
            <p className="mt-1.5 text-[13px] text-muted">
              {source.type === "website" && source.originalUrl ? (
                <a href={source.originalUrl} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline">
                  {source.originalUrl}
                </a>
              ) : (
                source.fileName ?? "Pasted text"
              )}
              {" · "}
              {formatWords(source.wordCount)}
              {source.pageCount ? ` · ${source.pageCount} pages` : ""}
              {" · processed " + relativeDate(source.updatedAt)}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setRenaming(true)}>
            <Pencil size={14} aria-hidden />
            Rename
          </Button>
        </div>
      </section>

      {/* Extracted outline */}
      <section className="rounded-card border border-line bg-surface shadow-card" aria-labelledby="outline-heading">
        <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
          <div>
            <h2 id="outline-heading" className="text-[15px] font-bold text-ink">
              Extracted content outline
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {included.size} of {sections.length} sections selected · {formatWords(includedWords)} included
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const all = new Set(sections.map((s) => s.id));
                setIncluded(all);
                void api.patch(`/api/sources/${source.id}`, { includedSectionIds: [...all] }).catch(() => undefined);
              }}
            >
              Select all
            </Button>
          </div>
        </div>
        <ol className="divide-y divide-line">
          {sections.map((s) => (
            <li key={s.id} className="px-6 py-3">
              <div className="flex items-center justify-between gap-3">
                <Checkbox
                  checked={included.has(s.id)}
                  onChange={(v) => void toggleSection(s.id, v)}
                  label={s.title}
                />
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-faint">{s.words} w</span>
                  <Button variant="ghost" size="sm" onClick={() => setPreview(s)}>
                    <Eye size={14} aria-hidden />
                    Preview
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Generation configuration */}
      <section className="rounded-card border border-line bg-surface p-6 shadow-card" aria-labelledby="gen-heading">
        <h2 id="gen-heading" className="text-[15px] font-bold text-ink">
          Generate learning material
        </h2>

        <fieldset className="mt-5">
          <legend className="mb-2 text-[13px] font-semibold text-ink">Choose output</legend>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <OutputOption selected={output === "deck"} onClick={() => setOutput("deck")} icon={<BookOpenText size={16} aria-hidden />} label="Flashcards" />
            <OutputOption selected={output === "notes"} onClick={() => setOutput("notes")} icon={<FileText size={16} aria-hidden />} label="Summary & notes" />
            <OutputOption disabled icon={<BookOpenText size={16} aria-hidden />} label="Quiz" badge="v1.1" />
            <OutputOption disabled icon={<FileText size={16} aria-hidden />} label="Learning plan" badge="v1.2" />
          </div>
        </fieldset>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Difficulty" htmlFor="difficulty">
            <Select id="difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value as GenerateConfig["difficulty"])}>
              <option value="match">Match source level</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </Select>
          </Field>
          <Field label="Amount" htmlFor="amount">
            <Select id="amount" value={amount} onChange={(e) => setAmount(e.target.value as GenerateConfig["amount"])}>
              <option value="short">Short — just the essentials</option>
              <option value="balanced">Balanced</option>
              <option value="comprehensive">Comprehensive</option>
            </Select>
          </Field>
          {output === "deck" && (
            <Field label="Target card count" htmlFor="cardcount" hint="Optional — leave empty for the default for your chosen amount.">
              <TextInput
                id="cardcount"
                type="number"
                min={4}
                max={60}
                inputMode="numeric"
                value={cardCount}
                onChange={(e) => setCardCount(e.target.value)}
                placeholder="e.g. 20"
              />
            </Field>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          aria-expanded={showAdvanced}
          className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline"
        >
          <ChevronDown size={15} aria-hidden className={cn("transition-transform", showAdvanced && "rotate-180")} />
          Advanced options
        </button>
        {showAdvanced && (
          <div className="mt-4 grid gap-4 rounded-[10px] border border-line bg-surface-2/50 p-4 sm:grid-cols-2">
            {output === "deck" && (
              <Field label="Flashcard style" htmlFor="style">
                <Select id="style" value={style} onChange={(e) => setStyle(e.target.value as NonNullable<GenerateConfig["style"]>)}>
                  <option value="qa">Question–answer</option>
                  <option value="definition">Definition</option>
                </Select>
              </Field>
            )}
            <Field label="Language" htmlFor="genlang" hint="The offline generator produces English output.">
              <Select id="genlang" value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="auto">Auto-detect from source</option>
                <option value="en">English</option>
                <option value="de">German</option>
                <option value="fr">French</option>
                <option value="es">Spanish</option>
              </Select>
            </Field>
          </div>
        )}

        {genError && (
          <div role="alert" className="mt-4 rounded-[9px] border border-danger/40 bg-danger-soft px-3.5 py-2.5">
            <p className="text-[13px] font-semibold text-danger">{genError.message}</p>
            {genError.hint && <p className="mt-0.5 text-xs leading-snug text-danger/80">{genError.hint}</p>}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] leading-snug text-muted">
            You’ll review and edit everything before it’s saved to your library.
          </p>
          <Button size="lg" loading={generating} onClick={generate}>
            <Sparkles size={16} aria-hidden />
            {generating ? "Generating…" : output === "deck" ? "Generate flashcards" : "Generate notes"}
          </Button>
        </div>
      </section>

      {/* Section preview dialog */}
      <Dialog open={preview != null} onClose={() => setPreview(null)} title={preview?.title ?? ""} size="lg">
        <div className="quiet-scroll max-h-[55vh] space-y-4 overflow-y-auto pr-1">
          {preview?.paragraphs.map((p, i) => (
            <p key={i} className="text-sm leading-relaxed text-ink">{p}</p>
          ))}
          {preview && preview.paragraphs.length === 0 && (
            <p className="text-sm text-muted">This section is empty.</p>
          )}
        </div>
        {preview && (
          <p className="mt-4 border-t border-line pt-3 text-xs text-faint">
            {preview.words} words · extracted from your source
          </p>
        )}
      </Dialog>
    </div>
  );
}

function OutputOption({
  selected,
  onClick,
  icon,
  label,
  badge,
  disabled,
}: {
  selected?: boolean;
  onClick?: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      aria-pressed={disabled ? undefined : selected}
      className={cn(
        "relative flex flex-col items-start gap-1.5 rounded-[10px] border px-3.5 py-3 text-left text-[13px] font-semibold transition-colors",
        disabled && "cursor-default border-line bg-surface-2/60 text-faint",
        !disabled && selected && "border-primary bg-primary-soft text-primary",
        !disabled && !selected && "border-line bg-surface text-ink hover:border-primary/50",
      )}
    >
      <span className={cn(selected ? "text-primary" : "text-muted")}>{icon}</span>
      {label}
      {badge && (
        <Badge tone="neutral" className="absolute right-2 top-2">{badge}</Badge>
      )}
    </button>
  );
}
