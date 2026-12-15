import { newId } from "./db";
import { extractError } from "./extract";
import { freshSched } from "./schedule";
import { similarity } from "./text";
import type { Flashcard, GenerateConfig, NotesSection, SourceSection } from "./types";

/* Provider-agnostic LLM adapter (spec §13). Two gateway styles are supported:
 * 1. Anthropic-compatible (ANTHROPIC_BASE_URL / ANTHROPIC_AUTH_TOKEN / ANTHROPIC_MODEL)
 *    — POST {base}/v1/messages
 * 2. OpenAI-compatible (AI_API_KEY / AI_BASE_URL / AI_MODEL)
 *    — POST {base}/chat/completions
 * Without any configuration, generation falls back to the offline extractive
 * generator in generate.ts — the UI labels which one ran. Keys stay on the
 * server via .env.local (gitignored). */

export interface LlmMessage {
  role: "user" | "assistant";
  content: string;
}

export function anthropicAvailable(): boolean {
  return Boolean(
    process.env.ANTHROPIC_AUTH_TOKEN &&
      process.env.ANTHROPIC_BASE_URL &&
      process.env.ANTHROPIC_MODEL,
  );
}

export function aiAvailable(): boolean {
  return (
    anthropicAvailable() ||
    Boolean(process.env.AI_API_KEY && process.env.AI_BASE_URL && process.env.AI_MODEL)
  );
}

function providerError(status: number, body: string): Error & { code: string; hint?: string } {
  let detail = body.slice(0, 200);
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } | string };
    if (typeof parsed.error === "string") detail = parsed.error;
    else if (parsed.error?.message) detail = parsed.error.message;
  } catch {
    // keep raw slice
  }
  const hint =
    status === 401 || status === 403
      ? "The API key was rejected by the gateway. Check ANTHROPIC_AUTH_TOKEN on the server and restart."
      : undefined;
  return extractError(
    "ai_provider_error",
    `The AI provider returned HTTP ${status}. ${detail}`,
    hint,
  );
}

function anthropicUrl(): string {
  const raw = (process.env.ANTHROPIC_BASE_URL ?? "").replace(/\/+$/, "");
  return raw.endsWith("/v1") ? `${raw}/messages` : `${raw}/v1/messages`;
}

/** Single completion through whichever provider is configured. */
export async function callLLM(opts: {
  system?: string;
  messages: LlmMessage[];
  maxTokens?: number;
  temperature?: number;
}): Promise<string> {
  if (anthropicAvailable()) {
    let res: Response;
    try {
      res = await fetch(anthropicUrl(), {
        method: "POST",
        signal: AbortSignal.timeout(90_000),
        headers: {
          "Content-Type": "application/json",
          "x-api-key": process.env.ANTHROPIC_AUTH_TOKEN!,
          "authorization": `Bearer ${process.env.ANTHROPIC_AUTH_TOKEN}`,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: process.env.ANTHROPIC_MODEL,
          max_tokens: opts.maxTokens ?? 1024,
          temperature: opts.temperature ?? 0.4,
          ...(opts.system ? { system: opts.system } : {}),
          messages: opts.messages,
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw extractError(
        "ai_provider_error",
        `The AI provider request failed. ${msg}`,
        "The gateway may be unreachable from this server. Try again shortly.",
      );
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw providerError(res.status, body);
    }
    const data = (await res.json()) as { content?: { type?: string; text?: string }[] };
    const text = (data.content ?? [])
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("")
      .trim();
    if (!text) {
      throw extractError("ai_output_invalid", "The AI returned an empty response.", "Try again.");
    }
    return text;
  }

  // OpenAI-compatible gateway
  let res: Response;
  try {
    res = await fetch(`${process.env.AI_BASE_URL!.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(90_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL,
        temperature: opts.temperature ?? 0.4,
        max_tokens: opts.maxTokens ?? 1024,
        messages: [
          ...(opts.system ? [{ role: "system", content: opts.system }] : []),
          ...opts.messages,
        ],
      }),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw extractError("ai_provider_error", `The AI provider request failed. ${msg}`);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw providerError(res.status, body);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) {
    throw extractError("ai_output_invalid", "The AI returned an empty response.", "Try again.");
  }
  return text;
}

/** Models sometimes wrap JSON in markdown fences — peel them off. */
export function parseJsonLoose<T>(text: string): T {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const starts = [t.indexOf("{"), t.indexOf("]")].filter((i) => i >= 0);
  void starts;
  const firstObj = t.indexOf("{");
  const firstArr = t.indexOf("[");
  const first = [firstObj, firstArr].filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? -1;
  const last = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (first >= 0 && last > first) t = t.slice(first, last + 1);
  return JSON.parse(t) as T;
}

/** Where the stream route should send its request (null = no provider). */
export function llmStreamTarget(): {
  style: "anthropic" | "openai";
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
} | null {
  if (anthropicAvailable()) {
    return {
      style: "anthropic",
      url: anthropicUrl(),
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_AUTH_TOKEN!,
        "authorization": `Bearer ${process.env.ANTHROPIC_AUTH_TOKEN}`,
        "anthropic-version": "2023-06-01",
      },
      body: {
        model: process.env.ANTHROPIC_MODEL,
        max_tokens: 700,
        temperature: 0.5,
        stream: true,
      },
    };
  }
  if (process.env.AI_API_KEY && process.env.AI_BASE_URL && process.env.AI_MODEL) {
    return {
      style: "openai",
      url: `${process.env.AI_BASE_URL.replace(/\/+$/, "")}/chat/completions`,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.AI_API_KEY}`,
      },
      body: {
        model: process.env.AI_MODEL,
        max_tokens: 700,
        temperature: 0.5,
        stream: true,
      },
    };
  }
  return null;
}

/** Build an outline (sections) for a topic-only source, so downstream
 * generation works identically for all source types. */
export async function aiOutline(
  topic: string,
  objective?: string,
  level?: string,
): Promise<{
  title: string;
  sections: import("./types").SourceSection[];
  wordCount: number;
}> {
  const text = await callLLM({
    system: "You are a curriculum designer. Return ONLY valid JSON, no markdown fences.",
    maxTokens: 2500,
    messages: [
      {
        role: "user",
        content: [
          `Topic: ${topic}`,
          objective ? `Learning objective: ${objective}` : "",
          level ? `Learner level: ${level}` : "",
          "Design 4–8 teachable sections. For each section write 2–3 explanatory paragraphs of source material the learner will study.",
          'Respond with JSON: {"title":"...","sections":[{"title":"...","paragraphs":["...","..."]}]}',
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ],
  });

  let parsed: { title?: unknown; sections?: { title?: unknown; paragraphs?: unknown }[] };
  try {
    parsed = parseJsonLoose(text);
  } catch {
    throw extractError("ai_output_invalid", "The AI response was not valid JSON.", "Try again.");
  }
  const sections = (parsed.sections ?? [])
    .map((s) => ({
      id: newId(),
      title: typeof s.title === "string" ? s.title : "Section",
      paragraphs: Array.isArray(s.paragraphs)
        ? s.paragraphs.filter((p): p is string => typeof p === "string" && p.length > 30)
        : [],
      words: 0,
    }))
    .filter((s) => s.paragraphs.length > 0)
    .map((s) => ({ ...s, words: s.paragraphs.join(" ").split(/\s+/).length }));
  if (sections.length === 0) {
    throw extractError(
      "ai_output_invalid",
      "The AI returned no usable outline.",
      "Try rephrasing the topic.",
    );
  }
  return {
    title: typeof parsed.title === "string" && parsed.title ? parsed.title : topic,
    sections: sections.slice(0, 12),
    wordCount: sections.reduce((n, s) => n + s.words, 0),
  };
}

interface RawCard {
  front?: unknown;
  back?: unknown;
  sourceReference?: unknown;
}

export async function aiGenerate(
  sections: SourceSection[],
  config: GenerateConfig,
): Promise<{ cards?: Flashcard[]; notes?: { summary: string[]; sections: NotesSection[] } }> {
  const target =
    typeof config.cardCount === "number" && config.cardCount > 0
      ? Math.min(60, Math.max(4, config.cardCount))
      : { short: 8, balanced: 14, comprehensive: 24 }[config.amount];

  const material = sections
    .map((s) => `## ${s.title}\n${s.paragraphs.join("\n")}`)
    .join("\n\n")
    .slice(0, 60_000);

  const system = [
    "You create study material from learning sources.",
    "Return ONLY valid JSON matching the requested shape — no markdown fences, no commentary.",
    "Every card must test exactly one clear objective (spec: one idea per card).",
    "Avoid near-duplicate cards. Keep answers concise but sufficiently explanatory.",
    "Use sourceReference only for a section title that genuinely contains the answer — never invent citations.",
  ].join(" ");

  const user =
    config.output === "deck"
      ? [
          `Create ${target} flashcards.`,
          `Difficulty: ${config.difficulty}.`,
          `Card style: ${config.style === "scenario" ? "short scenario questions" : config.style === "definition" ? "definition questions" : "question-answer"}.`,
          "Respond with JSON: {\"cards\":[{\"front\":\"...\",\"back\":\"...\",\"sourceReference\":\"section title or omitted\"}]}",
          "",
          "SOURCE MATERIAL:",
          material,
        ].join("\n")
      : [
          "Create structured summary notes: a 5–8 bullet overview, then per-section key bullets.",
          "Respond with JSON: {\"summary\":[\"...\"],\"sections\":[{\"title\":\"...\",\"bullets\":[\"...\"]}]}",
          "",
          "SOURCE MATERIAL:",
          material,
        ].join("\n");

  const content = await callLLM({ system, messages: [{ role: "user", content: user }], maxTokens: 4000 });

  let parsed: { cards?: RawCard[]; summary?: unknown; sections?: unknown };
  try {
    parsed = parseJsonLoose(content);
  } catch {
    throw extractError(
      "ai_output_invalid",
      "The AI response was not valid JSON.",
      "Retrying usually resolves this.",
    );
  }

  if (config.output === "deck") {
    const cards = validateCards(parsed.cards ?? [], target);
    if (cards.length === 0) {
      throw extractError(
        "ai_output_invalid",
        "The AI returned no usable flashcards.",
        "Retry generation, or adjust the selected sections.",
      );
    }
    return { cards };
  }

  const summary = Array.isArray(parsed.summary)
    ? parsed.summary.filter((b): b is string => typeof b === "string" && b.length > 8).slice(0, 10)
    : [];
  const noteSections = Array.isArray(parsed.sections)
    ? (parsed.sections as { title?: unknown; bullets?: unknown }[])
        .map((s) => ({
          title: typeof s.title === "string" ? s.title : "Section",
          bullets: Array.isArray(s.bullets)
            ? s.bullets.filter((b): b is string => typeof b === "string" && b.length > 4).slice(0, 8)
            : [],
        }))
        .filter((s) => s.bullets.length > 0)
        .slice(0, 30)
    : [];
  if (summary.length === 0 && noteSections.length === 0) {
    throw extractError(
      "ai_output_invalid",
      "The AI returned no usable notes.",
      "Retry generation, or adjust the selected sections.",
    );
  }
  return { notes: { summary, sections: noteSections } };
}

/** Schema validation before anything reaches the library (spec §13). */
function validateCards(raw: RawCard[], target: number): Flashcard[] {
  const out: Flashcard[] = [];
  const backs: string[] = [];
  const fronts: string[] = [];
  for (const c of raw) {
    const front = typeof c.front === "string" ? c.front.trim() : "";
    const back = typeof c.back === "string" ? c.back.trim() : "";
    if (front.length < 4 || front.length > 400) continue;
    if (back.length < 2 || back.length > 600) continue;
    if (fronts.some((f) => similarity(f, front) > 0.7)) continue;
    if (backs.some((b) => similarity(b, back) > 0.7)) continue;
    fronts.push(front);
    backs.push(back);
    out.push({
      id: newId(),
      front,
      back,
      kind: "manual",
      sourceReference:
        typeof c.sourceReference === "string" && c.sourceReference.length > 0
          ? c.sourceReference
          : undefined,
      status: "new",
      sched: freshSched(),
    });
    if (out.length >= target) break;
  }
  return out;
}
