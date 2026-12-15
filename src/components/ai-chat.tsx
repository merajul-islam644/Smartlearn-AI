"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bot,
  Copy,
  History,
  MoreVertical,
  Plus,
  SendHorizonal,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { relativeDate } from "@/lib/shared";
import { Badge, Button, IconButton, Spinner, cn } from "./ui";
import { ConfirmDialog, DropdownMenu, useToast } from "./overlays";
import type { ChatLink } from "@/lib/chat-types";

/* Floating AI assistant launcher + panel (bottom-right, above the mobile
 * bottom nav). Contextual: carries the deck/source the learner is viewing.
 * Header kebab menu: New chat · Chat history · Configuration — each with its
 * own in-panel view. History and configuration live in this browser's
 * localStorage and are labeled as such.
 * Hidden in study mode — the launcher lives inside AppShell only. */

type View = "chat" | "history" | "config";

interface Msg {
  role: "user" | "assistant";
  text: string;
  links?: ChatLink[];
  /** Epoch ms — shown under the bubble. Absent in pre-upgrade history. */
  at?: number;
}

interface StoredConversation {
  id: string;
  title: string;
  updatedAt: string;
  messages: Msg[];
}

interface ChatConfig {
  includeContext: boolean;
  saveHistory: boolean;
}

const HISTORY_KEY = "sl-chat-history-v1";
const CONFIG_KEY = "sl-chat-config-v1";

const DEFAULT_CONFIG: ChatConfig = { includeContext: true, saveHistory: true };

const SUGGESTIONS = [
  "What should I study?",
  "How am I doing?",
  "How does spaced repetition work?",
];

function contextFromPathname(pathname: string): { itemId?: string; itemKind?: "deck" | "notes" | "source" } {
  let m = pathname.match(/^\/flashcards\/decks\/([^/]+)$/);
  if (m) return { itemId: m[1], itemKind: "deck" };
  m = pathname.match(/^\/library\/items\/([^/]+)$/);
  if (m) return { itemId: m[1], itemKind: "deck" };
  m = pathname.match(/^\/library\/sources\/([^/]+)$/);
  if (m) return { itemId: m[1], itemKind: "source" };
  return {};
}

function loadConversations(): StoredConversation[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const list = raw ? (JSON.parse(raw) as StoredConversation[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function storeConversations(list: StoredConversation[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // storage unavailable — history stays in memory for this session
  }
}

function loadConfig(): ChatConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    return raw ? { ...DEFAULT_CONFIG, ...(JSON.parse(raw) as Partial<ChatConfig>) } : DEFAULT_CONFIG;
  } catch {
    return DEFAULT_CONFIG;
  }
}

function storeConfig(config: ChatConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // storage unavailable — config applies for this session only
  }
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function AiChatLauncher() {
  const router = useRouter();
  const pathname = usePathname();
  const { push } = useToast();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("chat");
  const [mode, setMode] = useState<"llm" | "offline" | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [config, setConfig] = useState<ChatConfig>(DEFAULT_CONFIG);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const conversationIdRef = useRef<string | null>(null);
  const contextRef = useRef(contextFromPathname(pathname));

  useEffect(() => {
    contextRef.current = contextFromPathname(pathname);
  }, [pathname]);

  // Local data loads on first open (localStorage is per-browser).
  useEffect(() => {
    if (!open) return;
    setConversations(loadConversations());
    setConfig(loadConfig());
  }, [open]);

  // Which assistant mode is active — so the badge is truthful from the start.
  useEffect(() => {
    if (!open || mode) return;
    api
      .get<{ mode: "llm" | "offline" }>("/api/chat")
      .then((res) => setMode(res.mode))
      .catch(() => setMode("offline"));
  }, [open, mode]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open, view]);

  useEffect(() => {
    if (view === "chat") scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, busy, view]);

  /* --------------------------- persistence --------------------------- */

  const upsertConversation = (msgs: Msg[]) => {
    const now = new Date().toISOString();
    const firstUser = msgs.find((m) => m.role === "user")?.text ?? "Conversation";
    const id = conversationIdRef.current ?? newId();
    conversationIdRef.current = id;
    const entry: StoredConversation = {
      id,
      title: firstUser.slice(0, 60) + (firstUser.length > 60 ? "…" : ""),
      updatedAt: now,
      messages: msgs,
    };
    setConversations((cur) => {
      const next = [entry, ...cur.filter((c) => c.id !== id)];
      storeConversations(next);
      return next;
    });
  };

  /* ------------------------------ actions ------------------------------ */

  /** Real-time reply: consumes the SSE stream and types the answer into the
   * panel live. Returns the streamed text (with its timestamp), or null when
   * streaming isn't available (no provider / non-SSE response) so the caller
   * falls back to the request/response route. */
  const streamReply = async (
    message: string,
    context: Record<string, unknown>,
  ): Promise<{ text: string; at?: number } | null> => {
    let res: Response;
    try {
      res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, ...context }),
      });
    } catch {
      return null;
    }
    if (!res.ok || !res.body) return null;
    if (!(res.headers.get("content-type") ?? "").includes("text/event-stream")) return null;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";
    let assistantAt: number | undefined;
    let streamError: string | null = null;

    const appendChunk = (chunk: string) => {
      full += chunk;
      setMessages((cur) => {
        const last = cur[cur.length - 1];
        if (last && last.role === "assistant") {
          return [...cur.slice(0, -1), { ...last, text: full }];
        }
        assistantAt = Date.now();
        return [...cur, { role: "assistant", text: full, at: assistantAt }];
      });
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload) continue;
        if (payload === "[DONE]") continue;
        try {
          const evt = JSON.parse(payload) as { text?: string; error?: string };
          if (evt.error) streamError = evt.error;
          else if (evt.text) appendChunk(evt.text);
        } catch {
          // partial line — ignore
        }
      }
    }

    if (streamError) {
      setError(streamError);
      return full ? { text: full, at: assistantAt } : null; // keep partial text if some arrived
    }
    return full.length > 0 ? { text: full, at: assistantAt } : null;
  };

  const send = async (text: string) => {
    const message = text.trim();
    if (message.length === 0 || busy) return;
    setError(null);
    setInput("");
    const userMsg: Msg = { role: "user", text: message, at: Date.now() };
    const base = [...messages, userMsg];
    setMessages(base);
    setBusy(true);
    const context = config.includeContext ? contextRef.current : {};

    // Real-time path when the AI tutor mode is active; graceful fallback to
    // the request/response route otherwise.
    if (mode === "llm") {
      const streamed = await streamReply(message, context);
      if (streamed !== null) {
        setBusy(false);
        requestAnimationFrame(() => inputRef.current?.focus());
        if (config.saveHistory) {
          const withReply: Msg[] = [
            ...base,
            { role: "assistant", text: streamed.text, at: streamed.at ?? Date.now() },
          ];
          upsertConversation(withReply);
        }
        return;
      }
    }

    try {
      const res = await api.post<{ reply: string; links?: ChatLink[]; mode: "llm" | "offline" }>(
        "/api/chat",
        { message, ...context },
      );
      setMode(res.mode);
      const withReply: Msg[] = [
        ...base,
        { role: "assistant", text: res.reply, links: res.links, at: Date.now() },
      ];
      setMessages(withReply);
      if (config.saveHistory) upsertConversation(withReply);
    } catch (err) {
      setError(
        err instanceof RequestFailed
          ? err.message
          : "The message could not be sent. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const newChat = () => {
    setMessages([]);
    setError(null);
    conversationIdRef.current = null;
    setView("chat");
  };

  const openConversation = (conv: StoredConversation) => {
    conversationIdRef.current = conv.id;
    setMessages(conv.messages);
    setError(null);
    setView("chat");
  };

  const clearHistory = () => {
    conversationIdRef.current = null;
    setConversations([]);
    storeConversations([]);
    setConfirmClear(false);
  };

  const updateConfig = (patch: Partial<ChatConfig>) => {
    setConfig((cur) => {
      const next = { ...cur, ...patch };
      storeConfig(next);
      return next;
    });
  };

  const followLink = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const copyMessage = async (text: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        // navigator.clipboard needs a secure context (https/localhost) — this
        // deployment is often opened over a LAN IP on plain http, so fall back
        // to the legacy execCommand path.
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("execCommand copy returned false");
      }
      push("success", "Copied to clipboard");
    } catch {
      push("error", "Couldn’t copy", "Select the text and copy it manually.");
    }
  };

  return (
    <>
      {/* Launcher */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Close AI assistant" : "Open AI assistant"}
        className={cn(
          "fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex h-12 w-12 items-center justify-center rounded-full shadow-pop transition-colors sm:right-6 sm:bottom-6",
          open ? "border border-line bg-surface text-ink" : "bg-primary text-white hover:bg-primary-hover",
        )}
      >
        {open ? <X size={20} aria-hidden /> : <Bot size={22} aria-hidden />}
      </button>

      {/* Panel */}
      {open && (
        <section
          role="dialog"
          aria-label="AI assistant"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
            }
          }}
          className="fixed right-4 bottom-[calc(7.5rem+env(safe-area-inset-bottom))] z-40 flex h-[min(720px,calc(100dvh-11.5rem-env(safe-area-inset-bottom)))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-pop rise-in sm:right-6 sm:bottom-24 sm:h-[min(780px,calc(100dvh-10rem))]"
        >
          {/* Header: bot + title · kebab menu · close (kebab sits left of the X) */}
          <div className="flex shrink-0 items-center gap-2.5 border-b border-line px-4 py-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-primary" aria-hidden>
              <Bot size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink">SmartLearn Assistant</p>
              {mode && (
                <Badge tone={mode === "llm" ? "primary" : "neutral"} className="mt-0.5">
                  {mode === "llm" ? "AI tutor" : "Offline assistant"}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-0.5 -mr-1.5">
              <DropdownMenu
                align="end"
                trigger={({ toggle }) => (
                  <IconButton label="Chat menu" onClick={toggle} aria-haspopup="menu">
                    <MoreVertical size={17} aria-hidden />
                  </IconButton>
                )}
                items={[
                  {
                    label: "New chat",
                    icon: <Plus size={15} aria-hidden />,
                    onSelect: () => {
                      newChat();
                    },
                  },
                  {
                    label: "Chat history",
                    icon: <History size={15} aria-hidden />,
                    onSelect: () => {
                      setConversations(loadConversations());
                      setView("history");
                    },
                  },
                  {
                    label: "Configuration",
                    icon: <Settings2 size={15} aria-hidden />,
                    onSelect: () => setView("config"),
                  },
                ]}
              />
              <IconButton label="Close assistant" onClick={() => setOpen(false)}>
                <X size={16} aria-hidden />
              </IconButton>
            </div>
          </div>

          {/* ------------------------------ views ------------------------------ */}

          {view === "chat" && (
            <>
              <div
                ref={scrollRef}
                aria-live="polite"
                className="quiet-scroll flex-1 space-y-3 overflow-y-auto px-4 py-4"
              >
                {messages.length === 0 && (
                  <div className="flex flex-col gap-2.5">
                    <div className="max-w-[85%] rounded-[14px] rounded-tl-[4px] bg-surface-2 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ink">
                      Hi! Ask me what to study next, how your retention looks, or how the scheduling works.
                    </div>
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void send(s)}
                        className="max-w-[85%] rounded-full border border-line bg-surface px-3 py-1.5 text-left text-[12.5px] font-semibold text-primary transition-colors hover:bg-primary-soft"
                      >
                        {s}
                      </button>
                    ))}
                    {mode === "offline" && (
                      <p className="mt-1 max-w-[95%] text-[11.5px] leading-snug text-faint">
                        No AI provider is configured on this server — I answer from your library data, honestly.
                      </p>
                    )}
                  </div>
                )}

                {messages.map((m, i) => (
                  <div key={i} className={cn("flex flex-col", m.role === "user" ? "items-end" : "items-start")}>
                    <div
                      className={cn(
                        "max-w-[85%] whitespace-pre-wrap px-3.5 py-2.5 text-[13.5px] leading-relaxed",
                        m.role === "user"
                          ? "rounded-[14px] rounded-br-[4px] bg-primary text-white"
                          : "rounded-[14px] rounded-tl-[4px] bg-surface-2 text-ink",
                      )}
                    >
                      {m.text}
                    </div>
                    {/* Time + copy, aligned with the bubble's side */}
                    <div className={cn("mt-1 flex items-center gap-1", m.role === "user" ? "flex-row-reverse" : "flex-row")}>
                      {m.at && (
                        <span className="text-[10.5px] leading-none text-faint">
                          {new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void copyMessage(m.text)}
                        aria-label={`Copy ${m.role} message`}
                        title="Copy"
                        className="flex h-6 w-6 items-center justify-center rounded-[6px] text-faint transition-colors hover:bg-surface-2 hover:text-ink"
                      >
                        <Copy size={12} aria-hidden />
                      </button>
                    </div>
                    {m.links && m.links.length > 0 && (
                      <div className="mt-1.5 flex max-w-[95%] flex-wrap gap-1.5">
                        {m.links.map((l) => (
                          <button
                            key={l.href + l.label}
                            type="button"
                            onClick={() => followLink(l.href)}
                            className="rounded-full border border-primary/40 bg-primary-soft px-2.5 py-1 text-[12px] font-semibold text-primary transition-colors hover:bg-primary hover:text-white"
                          >
                            {l.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {busy && (
                  <div className="flex items-center gap-2 text-[12.5px] text-muted" role="status">
                    <Spinner className="h-4 w-4" />
                    Thinking…
                  </div>
                )}

                {error && (
                  <p role="alert" className="max-w-[95%] rounded-[10px] border border-danger/40 bg-danger-soft px-3 py-2 text-[12.5px] leading-snug text-danger">
                    {error}
                  </p>
                )}
              </div>

              <form
                className="flex shrink-0 items-center gap-2 border-t border-line px-3 py-2.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send(input);
                }}
              >
                <label htmlFor="ai-chat-input" className="sr-only">
                  Ask the assistant
                </label>
                <input
                  id="ai-chat-input"
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={config.includeContext && contextRef.current.itemId ? "Ask about what you’re viewing…" : "Ask your study assistant…"}
                  maxLength={2000}
                  autoComplete="off"
                  className="h-10 min-w-0 flex-1 rounded-input border border-line bg-surface px-3 text-sm text-ink placeholder:text-faint focus:border-primary"
                />
                <IconButton
                  label="Send message"
                  variant="primary"
                  type="submit"
                  disabled={input.trim().length === 0 || busy}
                >
                  <SendHorizonal size={16} aria-hidden />
                </IconButton>
              </form>
            </>
          )}

          {view === "history" && (
            <div className="flex flex-1 flex-col overflow-hidden">
              <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
                <p className="flex items-center gap-2 text-[13px] font-bold text-ink">
                  <History size={15} className="text-muted" aria-hidden />
                  Chat history
                </p>
                <Button variant="ghost" size="sm" onClick={() => setView("chat")}>
                  <ArrowLeft size={14} aria-hidden />
                  Back to chat
                </Button>
              </div>
              <div className="quiet-scroll flex-1 overflow-y-auto px-3 py-3">
                {conversations.length === 0 ? (
                  <p className="px-1 py-8 text-center text-[13px] leading-relaxed text-muted">
                    No saved conversations yet. Chats you start are kept on this device only.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {conversations.map((conv) => (
                      <li key={conv.id}>
                        <button
                          type="button"
                          onClick={() => openConversation(conv)}
                          className="w-full rounded-[10px] border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary-soft/30"
                        >
                          <p className="truncate text-[13px] font-semibold text-ink">{conv.title}</p>
                          <p className="mt-0.5 text-[11.5px] text-muted">
                            {conv.messages.filter((m) => m.role === "user").length} question
                            {conv.messages.filter((m) => m.role === "user").length === 1 ? "" : "s"} · {relativeDate(conv.updatedAt)}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {conversations.length > 0 && (
                  <Button variant="danger-quiet" size="sm" className="mt-3 w-full" onClick={() => setConfirmClear(true)}>
                    <Trash2 size={14} aria-hidden />
                    Clear history on this device
                  </Button>
                )}
                <p className="mt-3 px-1 text-[11px] leading-snug text-faint">
                  History is stored only in this browser (localStorage) — it never leaves your device.
                </p>
              </div>
            </div>
          )}

          {view === "config" && (
            <div className="flex flex-1 flex-col overflow-hidden">
              <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
                <p className="flex items-center gap-2 text-[13px] font-bold text-ink">
                  <Settings2 size={15} className="text-muted" aria-hidden />
                  Configuration
                </p>
                <Button variant="ghost" size="sm" onClick={() => setView("chat")}>
                  <ArrowLeft size={14} aria-hidden />
                  Back to chat
                </Button>
              </div>
              <div className="quiet-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4">
                <section>
                  <p className="text-[13px] font-bold text-ink">Assistant mode</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                    {mode === "llm"
                      ? "Connected to an AI provider — replies are generated by the model, grounded in your library."
                      : "Offline assistant — replies come from your real library data (due cards, stats, saved decks). Connect an AI provider on the server for full tutoring."}
                  </p>
                </section>

                <label className="flex cursor-pointer items-start justify-between gap-4">
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-ink">Use page context</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted">
                      Send the deck or source you’re viewing with your question.
                    </span>
                  </span>
                  <ChatSwitch
                    checked={config.includeContext}
                    onChange={(v) => updateConfig({ includeContext: v })}
                    label="Use page context"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-4">
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-ink">Save chat history</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted">
                      Keep conversations on this device so you can revisit them. Existing history stays even when this is off.
                    </span>
                  </span>
                  <ChatSwitch
                    checked={config.saveHistory}
                    onChange={(v) => updateConfig({ saveHistory: v })}
                    label="Save chat history"
                  />
                </label>

                <p className="text-[11px] leading-snug text-faint">
                  Settings apply to this browser only and take effect immediately.
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={clearHistory}
        title="Clear chat history?"
        message="All conversations saved on this device will be removed."
        consequence="This can’t be undone."
        confirmLabel="Clear history"
      />
    </>
  );
}

function ChatSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <span className="relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors"
      aria-hidden
      data-on={checked}
      style={{ background: checked ? "var(--primary)" : "var(--surface-2)", border: checked ? "none" : "1px solid var(--line)" }}
    >
      <span
        className={cn(
          "absolute h-4 w-4 rounded-full bg-white shadow-sm transition-all",
          checked ? "right-1" : "left-1",
        )}
      />
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
    </span>
  );
}
