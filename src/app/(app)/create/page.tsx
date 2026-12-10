"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import {
  ArrowLeft,
  ClipboardPaste,
  FileText,
  Globe,
  Loader2,
  Sparkles,
  Type,
  UploadCloud,
  Video,
} from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { Badge, Button, Field, FileDropzone, Select, TextArea, TextInput, cn } from "@/components/ui";
import { PageContainer, PageHeader } from "@/components/shell";
import { useToast } from "@/components/overlays";
import type { Source } from "@/lib/types";

type Kind = "website" | "pdf" | "video" | "text" | "topic";

const KINDS: {
  kind: Kind;
  title: string;
  desc: string;
  icon: typeof Globe;
  disabled?: boolean;
  badge?: string;
}[] = [
  { kind: "website", title: "Website", desc: "Articles, docs, blog posts, wikis", icon: Globe },
  { kind: "pdf", title: "PDF", desc: "Chapters, slides, papers, handouts", icon: FileText },
  { kind: "video", title: "Video", desc: "Lectures and talks with captions", icon: Video, disabled: true, badge: "v1.2" },
  { kind: "text", title: "Pasted text", desc: "Your own notes or a transcript", icon: Type },
  { kind: "topic", title: "Topic", desc: "Start from a subject or objective", icon: Sparkles },
];

function CreateFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const { push } = useToast();
  const initial = params.get("kind") as Kind | null;
  const [kind, setKind] = useState<Kind | null>(
    initial && KINDS.some((k) => k.kind === initial) ? initial : null,
  );

  const kindMeta = kind ? KINDS.find((k) => k.kind === kind)! : null;
  const subtitles: Record<Kind, string> = {
    website: "Paste a link to an article, documentation page, or wiki.",
    pdf: "Upload a text-based PDF — chapters, slides, or papers.",
    video: "",
    text: "Paste your own notes, a transcript, or any study material.",
    topic: "Describe what you want to learn. This needs an AI provider.",
  };

  return (
    <PageContainer width="narrow">
      <PageHeader
        breadcrumbs={kindMeta ? [{ label: "Create", href: "/create" }, { label: kindMeta.title }] : undefined}
        title={kindMeta ? kindMeta.title : "What do you want to learn from?"}
        subtitle={
          kindMeta
            ? subtitles[kindMeta.kind]
            : "Pick a source. SmartLearn AI will extract the useful knowledge and turn it into study material."
        }
        actions={
          kind ? (
            <Button variant="ghost" onClick={() => setKind(null)}>
              <ArrowLeft size={15} aria-hidden />
              Change source
            </Button>
          ) : undefined
        }
      />

      {!kind ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              disabled={k.disabled}
              onClick={() => setKind(k.kind)}
              className={cn(
                "group flex flex-col rounded-card border bg-surface p-5 text-left shadow-card transition-colors",
                k.disabled
                  ? "cursor-default border-line opacity-60"
                  : "border-line hover:border-primary/60 hover:bg-primary-soft/20",
              )}
            >
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary" aria-hidden>
                  <k.icon size={20} />
                </span>
                {k.badge && <Badge tone="neutral">{k.badge} — planned</Badge>}
              </div>
              <p className="mt-3.5 text-[15px] font-bold text-ink">{k.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">
                {k.disabled ? "Video transcript ingestion arrives in version 1.2. Until then, paste a transcript as text." : k.desc}
              </p>
            </button>
          ))}
        </div>
      ) : kind === "website" ? (
        <WebsiteForm onDone={(id) => router.push(`/library/sources/${id}`)} pushToast={push} />
      ) : kind === "pdf" ? (
        <PdfForm onDone={(id) => router.push(`/library/sources/${id}`)} pushToast={push} />
      ) : kind === "text" ? (
        <TextForm onDone={(id) => router.push(`/library/sources/${id}`)} pushToast={push} />
      ) : kind === "topic" ? (
        <TopicForm onDone={(id) => router.push(`/library/sources/${id}`)} pushToast={push} />
      ) : null}
    </PageContainer>
  );
}

type PushToast = ReturnType<typeof useToast>["push"];

function SubmitError({ message, hint }: { message?: string; hint?: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-[9px] border border-danger/40 bg-danger-soft px-3.5 py-2.5">
      <p className="text-[13px] font-semibold text-danger">{message}</p>
      {hint && <p className="mt-0.5 text-xs leading-snug text-danger/80">{hint}</p>}
    </div>
  );
}

function WebsiteForm({ onDone, pushToast }: { onDone: (id: string) => void; pushToast: PushToast }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^https?:\/\/[^\s]+\.[^\s]{2,}/i.test(url.trim())) {
      setFieldError("Enter a full URL starting with https://");
      return;
    }
    setFieldError(undefined);
    setBusy(true);
    try {
      const res = await api.post<{ source: Source }>("/api/sources", { type: "website", url: url.trim() });
      pushToast("success", "Website received", "We’ll notify you when processing finishes.");
      onDone(res.source.id);
    } catch (err) {
      setBusy(false);
      if (err instanceof RequestFailed) setError({ message: err.message, hint: err.apiError.hint });
      else setError({ message: "Something went wrong. Check your connection and try again." });
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <SubmitError message={error?.message} hint={error?.hint} />
      <Field
        label="Website URL"
        htmlFor="url"
        error={fieldError}
        hint="Most articles, documentation, and wiki pages work well. Pages behind logins or heavy JavaScript may not."
        required
      >
        <TextInput
          id="url"
          type="url"
          inputMode="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          invalid={Boolean(fieldError)}
          placeholder="https://example.com/article"
        />
      </Field>
      <Button type="submit" size="lg" loading={busy}>
        Analyze website
      </Button>
    </form>
  );
}

function PdfForm({ onDone, pushToast }: { onDone: (id: string) => void; pushToast: PushToast }) {
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [dropError, setDropError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState<string>();

  const upload = async (file: File) => {
    setError(null);
    setDropError(undefined);
    if (!/\.pdf$/i.test(file.name)) {
      setDropError("Only PDF files are supported. Export or print your document to PDF first.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setDropError("That file is over the 20 MB limit. Split or compress the PDF, then upload again.");
      return;
    }
    setFileName(file.name);
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await api.upload<{ source: Source }>("/api/sources", form);
      pushToast("success", "PDF received", "We’ll notify you when processing finishes.");
      onDone(res.source.id);
    } catch (err) {
      setBusy(false);
      setFileName(undefined);
      if (err instanceof RequestFailed) setError({ message: err.message, hint: err.apiError.hint });
      else setError({ message: "The upload failed. Check your connection and try again." });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <SubmitError message={error?.message} hint={error?.hint} />
      <FileDropzone onFile={upload} busy={busy} error={dropError} fileName={busy ? fileName : undefined} />
      <p className="text-[13px] leading-relaxed text-muted">
        Text-based PDFs work best. Scanned, image-only documents can’t be read yet — processing will say so
        clearly if that happens.
      </p>
    </div>
  );
}

function TextForm({ onDone, pushToast }: { onDone: (id: string) => void; pushToast: PushToast }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const { push } = useToast();

  const stats = useMemo(() => {
    const words = (text.match(/[\p{L}\p{N}'’-]+/gu) ?? []).length;
    return { words, chars: text.length };
  }, [text]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (text.trim().length < 200) {
      setFieldError("Paste a bit more text — at least a few paragraphs are needed to build study material.");
      return;
    }
    setFieldError(undefined);
    setBusy(true);
    try {
      const res = await api.post<{ source: Source }>("/api/sources", { type: "text", text });
      pushToast("success", "Text received", "We’ll notify you when processing finishes.");
      onDone(res.source.id);
    } catch (err) {
      setBusy(false);
      if (err instanceof RequestFailed) setError({ message: err.message, hint: err.apiError.hint });
      else setError({ message: "Something went wrong. Check your connection and try again." });
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setText((t) => (t ? t + "\n\n" + clip : clip));
        push("success", "Pasted from clipboard");
      }
    } catch {
      push("error", "Couldn’t read the clipboard", "Your browser needs permission — paste manually with Ctrl+V instead.");
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <SubmitError message={error?.message} hint={error?.hint} />
      <Field
        label="Your text"
        htmlFor="pasted-text"
        error={fieldError}
        required
      >
        <TextArea
          id="pasted-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          invalid={Boolean(fieldError)}
          className="min-h-64"
          placeholder="Paste notes, an article, a transcript…"
          aria-describedby="text-stats"
        />
        <div id="text-stats" className="mt-1.5 flex items-center justify-between text-xs text-muted">
          <span>
            {stats.words.toLocaleString()} words · {stats.chars.toLocaleString()} characters
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={pasteFromClipboard}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <ClipboardPaste size={13} aria-hidden />
              Paste
            </button>
            {text && (
              <button
                type="button"
                onClick={() => setText("")}
                className="font-semibold text-muted hover:text-danger"
              >
                Clear
              </button>
            )}
          </span>
        </div>
      </Field>
      <Button type="submit" size="lg" loading={busy}>
        Process text
      </Button>
    </form>
  );
}

function TopicForm({ onDone, pushToast }: { onDone: (id: string) => void; pushToast: PushToast }) {
  const [topic, setTopic] = useState("");
  const [objective, setObjective] = useState("");
  const [level, setLevel] = useState("beginner");
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (topic.trim().length < 3) {
      setFieldError("Name the topic you want to learn.");
      return;
    }
    setFieldError(undefined);
    setBusy(true);
    try {
      const res = await api.post<{ source: Source }>("/api/sources", {
        type: "topic",
        topic: topic.trim(),
        objective: objective.trim() || undefined,
        level,
      });
      pushToast("success", "Topic received", "We’ll notify you when the outline is ready.");
      onDone(res.source.id);
    } catch (err) {
      setBusy(false);
      if (err instanceof RequestFailed) setError({ message: err.message, hint: err.apiError.hint });
      else setError({ message: "Something went wrong. Check your connection and try again." });
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <SubmitError message={error?.message} hint={error?.hint} />
      <Field label="Topic" htmlFor="topic" error={fieldError} hint="For example: “The French Revolution” or “React hooks”." required>
        <TextInput id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} invalid={Boolean(fieldError)} placeholder="What do you want to learn?" />
      </Field>
      <Field label="Learning objective" htmlFor="objective" hint="Optional — what should you be able to do afterwards?">
        <TextInput id="objective" value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="e.g. Explain the causes and consequences" />
      </Field>
      <Field label="Your level" htmlFor="level">
        <Select id="level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </Select>
      </Field>
      <p className="rounded-[9px] border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-[13px] leading-relaxed text-warning">
        Topic-based sources need an AI provider, which isn’t configured on this server. If generation fails,
        start from a website, PDF, or pasted text instead — those never need one.
      </p>
      <Button type="submit" size="lg" loading={busy}>
        Continue with topic
      </Button>
    </form>
  );
}

export default function CreatePage() {
  return (
    <Suspense
      fallback={
        <PageContainer width="narrow">
          <div className="flex items-center gap-2 text-sm text-muted">
            <Loader2 size={16} className="animate-spin" aria-hidden />
            Loading…
          </div>
        </PageContainer>
      }
    >
      <CreateFlow />
    </Suspense>
  );
}
