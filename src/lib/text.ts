/* Text utilities shared by extraction and the offline study generator.
   Deliberately dependency-free and deterministic. */

const STOPWORDS = new Set(
  `a about above after again against all am an and any are as at be because been before being below between both but by can cannot could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself me more most my myself no nor not of off on once only or other ought our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why with would you your yours yourself yourselves also may might must shall will one two three however therefore thus via etc eg ie using used use make makes made many much often based including include includes example examples like just new first second third chapter section page figure table`
    .split(/\s+/),
);

/** Split raw text into sentences; tolerant of abbreviations and decimals. */
export function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const parts = cleaned.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? [];
  return parts
    .map((s) => s.trim())
    .filter((s) => s.length >= 24 && s.length <= 420 && /[a-z]/i.test(s));
}

export function words(text: string): number {
  return (text.match(/[\p{L}\p{N}'’-]+/gu) ?? []).length;
}

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}'’-]+/gu) ?? []).filter(
    (t) => t.length > 2,
  );
}

function contentTokens(text: string): string[] {
  return tokenize(text).filter((t) => !STOPWORDS.has(t));
}

/** Frequency map of meaningful terms, longest-first for stable display. */
export function keyTerms(text: string, limit = 12): string[] {
  const counts = new Map<string, number>();
  for (const t of contentTokens(text)) {
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, limit)
    .map(([t]) => t);
}

/** Score a sentence 0..1 for how likely it teaches something on its own. */
export function sentenceScore(sentence: string, termFreq: Map<string, number>): number {
  const toks = contentTokens(sentence);
  if (toks.length < 4) return 0;
  let freqScore = 0;
  for (const t of toks) freqScore += termFreq.get(t) ?? 0;
  const density = freqScore / toks.length; // mean term frequency
  const lenScore = Math.min(toks.length, 26) / 26; // prefer fuller sentences
  const patternScore = definitionPattern(sentence) ? 0.9 : 0;
  const badScore = /\b(figure|table|click|http|www\.|©|copyright)\b/i.test(sentence)
    ? -0.5
    : 0;
  return clamp(density * 0.4 + lenScore * 0.35 + patternScore * 0.35 + badScore);
}

export function definitionPattern(sentence: string): RegExpMatchArray | null {
  const m = sentence.match(
    /\b([A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]+)*)\s+(?:is|are|refers to|means|describes|denotes)\s+(?:a|an|the|any|used|defined|considered|when)?\s*[^.]{8,}/,
  );
  if (!m) return null;
  // Reject pronoun/demonstrative subjects — "This is because…" is not a
  // definition of "This".
  const subject = m[1];
  if (/^(This|These|Those|It|They|There|He|She|We|You|That)$/i.test(subject.trim())) return null;
  return m;
}

export function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function clamp(n: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, n));
}

/** Jaccard similarity over token trigrams — used to drop near-duplicate cards. */
export function similarity(a: string, b: string): number {
  const setA = new Set(contentTokens(a));
  const setB = new Set(contentTokens(b));
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const t of setA) if (setB.has(t)) shared++;
  return shared / (setA.size + setB.size - shared);
}
