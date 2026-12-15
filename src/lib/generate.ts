import { newId } from "./db";
import { aiAvailable, aiGenerate } from "./ai";
import {
  clamp,
  definitionPattern,
  keyTerms,
  sentenceScore,
  similarity,
  splitSentences,
  tokenize,
  titleCase,
} from "./text";
import { freshSched } from "./schedule";
import type {
  Flashcard,
  GenerateConfig,
  NotesSection,
  SourceSection,
} from "./types";

export interface GenerateResult {
  generator: "extractive" | "llm";
  cards?: Flashcard[];
  notes?: { summary: string[]; sections: NotesSection[] };
  /** Set when an LLM was configured but failed and the offline generator
   * stepped in — surfaced to the learner so nothing is silently downgraded. */
  notice?: string;
}

const AMOUNT_TARGETS: Record<GenerateConfig["amount"], number> = {
  short: 8,
  balanced: 14,
  comprehensive: 24,
};

interface Cand {
  sentence: string;
  sectionTitle: string;
  score: number;
  kind: "definition" | "cloze" | "recall";
  focus?: string;
}

/* --------------------------- public entry --------------------------- */

export async function generateMaterial(
  sections: SourceSection[],
  config: GenerateConfig,
): Promise<GenerateResult> {
  if (aiAvailable()) {
    try {
      const result = await aiGenerate(sections, config);
      return { generator: "llm", ...result };
    } catch (err) {
      // The provider was configured but failed (bad key, gateway down,
      // invalid output). Degrade honestly to the offline generator instead
      // of failing the whole request — the UI shows the notice.
      const detail =
        err instanceof Error && "code" in err
          ? (err as Error & { hint?: string }).message
          : err instanceof Error
            ? err.message
            : "Unknown provider error";
      const offline =
        config.output === "deck"
          ? { cards: extractiveDeck(sections, config) }
          : { notes: extractiveNotes(sections) };
      return {
        generator: "extractive",
        ...offline,
        notice: `The AI provider failed (${detail}) — the offline generator produced this draft instead.`,
      };
    }
  }
  if (config.output === "deck") {
    return { generator: "extractive", cards: extractiveDeck(sections, config) };
  }
  return { generator: "extractive", notes: extractiveNotes(sections) };
}

/* ------------------------ extractive fallback ------------------------ */

function targetCount(config: GenerateConfig): number {
  const base = AMOUNT_TARGETS[config.amount];
  if (typeof config.cardCount === "number" && config.cardCount > 0) {
    return clamp(config.cardCount, 4, 60);
  }
  return base;
}

function trimAnswer(sentence: string, max = 320): string {
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max);
  const lastDot = cut.lastIndexOf(". ");
  return (lastDot > 80 ? cut.slice(0, lastDot + 1) : cut.trim()) + "…";
}

/** Build flashcards from real extracted text — deterministic, no hallucinated
 * content: every card's answer is a sentence from the source. */
export function extractiveDeck(
  sections: SourceSection[],
  config: GenerateConfig,
): Flashcard[] {
  const target = targetCount(config);
  const allText = sections.map((s) => s.paragraphs.join(" ")).join(" ");
  const termFreq = new Map<string, number>();
  for (const t of tokenize(allText)) termFreq.set(t, (termFreq.get(t) ?? 0) + 1);
  const terms = keyTerms(allText, 30);
  const termSet = new Set(terms);

  // Score sentences per section, keep the strongest candidates.
  const cands: Cand[] = [];

  for (const sec of sections) {
    const text = sec.paragraphs.join(" ");
    const sentences = splitSentences(text);
    const scored = sentences
      .map((sentence) => ({ sentence, score: sentenceScore(sentence, termFreq) }))
      .filter((s) => s.score > 0.12);

    for (const { sentence, score } of scored) {
      const def = definitionPattern(sentence);
      if (def) {
        cands.push({
          sentence,
          sectionTitle: sec.title,
          score: score + 0.25,
          kind: "definition",
          focus: def[1],
        });
        continue;
      }
      const candidates = keyTerms(sentence, 8).filter((t) => termSet.has(t) && t.length >= 4);
      // Prefer nouns-ish terms; skip adverb/participle endings when possible.
      const chosen =
        candidates.find((t) => !/ly$|ing$|ed$/.test(t)) ?? candidates[0];
      if (chosen && sentence.split(" ").length >= 10) {
        cands.push({
          sentence,
          sectionTitle: sec.title,
          score: score + 0.05,
          kind: "cloze",
          focus: chosen,
        });
      } else if (sentence.split(" ").length >= 12) {
        cands.push({
          sentence,
          sectionTitle: sec.title,
          score,
          kind: "recall",
        });
      }
    }
  }

  cands.sort((a, b) => b.score - a.score);

  // Spread candidates across sections and drop near-duplicates (spec §11).
  const bySection = new Map<string, Cand[]>();
  for (const c of cands) {
    const list = bySection.get(c.sectionTitle) ?? [];
    list.push(c);
    bySection.set(c.sectionTitle, list);
  }
  const perSectionCap = Math.ceil(target / Math.max(1, bySection.size)) + 1;
  const picked: Cand[] = [];
  const usedBacks: string[] = [];
  const usedFronts: string[] = [];

  const tooSimilar = (text: string, used: string[]) =>
    used.some((u) => similarity(text, u) > 0.6);

  let rounds = 0;
  while (picked.length < target && rounds < 40) {
    let addedThisRound = 0;
    for (const [, list] of bySection) {
      if (picked.length >= target) break;
      while (list.length > 0) {
        const c = list.shift()!;
        const sectionCount = picked.filter((p) => p.sectionTitle === c.sectionTitle).length;
        if (sectionCount >= perSectionCap) break;
        const back = c.kind === "cloze" ? c.focus ?? "" : c.sentence;
        const front = buildFront(c);
        if (tooSimilar(back, usedBacks) || tooSimilar(front, usedFronts)) continue;
        usedBacks.push(back);
        usedFronts.push(front);
        picked.push(c);
        addedThisRound++;
        break;
      }
    }
    if (addedThisRound === 0) break;
    rounds++;
  }

  return picked.map((c) => ({
    id: newId(),
    front: buildFront(c),
    back: c.kind === "cloze" ? c.focus! : trimAnswer(c.sentence),
    kind: c.kind,
    sourceReference: c.sectionTitle,
    status: "new" as const,
    sched: freshSched(),
  }));
}

function buildFront(c: Cand): string {
  if (c.kind === "definition") {
    return titleCase(`What is ${c.focus ?? "this term"}?`);
  }
  if (c.kind === "cloze" && c.focus) {
    const re = new RegExp(c.focus.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const blanked = c.sentence.replace(re, "______");
    return `Fill the blank: ${blanked}`;
  }
  const focus = keyTerms(c.sentence, 3)[0] ?? "this point";
  return `What’s the key point about ${focus}?`;
}

/* ------------------------- extractive notes ------------------------- */

export function extractiveNotes(sections: SourceSection[]): {
  summary: string[];
  sections: NotesSection[];
} {
  const allText = sections.map((s) => s.paragraphs.join(" ")).join(" ");
  const termFreq = new Map<string, number>();
  for (const t of tokenize(allText)) termFreq.set(t, (termFreq.get(t) ?? 0) + 1);

  const allScored: { sentence: string; score: number }[] = [];
  const outSections: NotesSection[] = [];

  for (const sec of sections) {
    const scored = splitSentences(sec.paragraphs.join(" "))
      .map((sentence) => ({ sentence, score: sentenceScore(sentence, termFreq) }))
      .sort((a, b) => b.score - a.score);
    allScored.push(...scored);
    outSections.push({
      title: sec.title,
      bullets: scored.slice(0, 3).map((s) => trimAnswer(s.sentence, 240)),
    });
  }

  const summary: string[] = [];
  for (const { sentence } of allScored.sort((a, b) => b.score - a.score)) {
    if (summary.length >= 7) break;
    if (summary.some((s) => similarity(s, sentence) > 0.5)) continue;
    summary.push(trimAnswer(sentence, 240));
  }

  return { summary, sections: outSections };
}
