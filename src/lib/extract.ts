import * as cheerio from "cheerio";
import pdfParse from "pdf-parse";
import { newId } from "./db";
import { words } from "./text";
import type { SourceSection } from "./types";

export interface ExtractResult {
  title: string;
  sections: SourceSection[];
  wordCount: number;
  pageCount?: number;
}

const MAX_HTML_BYTES = 3_000_000;

function section(title: string, paragraphs: string[]): SourceSection {
  const clean = paragraphs
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0);
  return {
    id: newId(),
    title: title.trim() || "Untitled section",
    paragraphs: clean,
    words: clean.reduce((n, p) => n + words(p), 0),
  };
}

/* ------------------------------ website ------------------------------ */

export async function extractWebsite(url: string): Promise<ExtractResult> {
  let hostname: string;
  try {
    hostname = new URL(url).hostname;
  } catch {
    throw extractError("invalid_url", "That URL could not be parsed.", "Check the address and include https://.");
  }

  let html: string;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(20_000),
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; SmartLearnAI/0.1; +https://smartlearn.ai)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (!res.ok) {
      throw extractError(
        "fetch_failed",
        `The site answered with HTTP ${res.status}.`,
        "Some sites block automated readers. Try copying the page text into the “Pasted text” source instead.",
      );
    }
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml|text\/plain/.test(type)) {
      throw extractError(
        "unsupported_content",
        `The URL points to ${type || "a non-HTML resource"}, not a web page.`,
        "For PDFs, use the PDF upload option.",
      );
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_HTML_BYTES) {
      throw extractError(
        "page_too_large",
        "The page is too large to process.",
        "Try a more specific page URL instead of a site index.",
      );
    }
    html = new TextDecoder("utf-8").decode(buf);
  } catch (err) {
    if (isExtractError(err)) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    const hint = /timeout|abort/i.test(msg)
      ? "The site took too long to respond. Try again, or paste the page text instead."
      : "The site may be unreachable from this server, or it may block automated readers. Pasting the page text works just as well.";
    throw extractError("fetch_failed", `Could not fetch ${hostname}. ${msg}`, hint);
  }

  if (/^\s*<</.test(html)) {
    throw extractError(
      "unsupported_content",
      "That URL serves a PDF.",
      "Use the PDF upload option for documents.",
    );
  }

  const $ = cheerio.load(html);
  $("script, style, noscript, iframe, svg, canvas, form, nav, footer, header, aside, [role='banner'], [role='navigation'], [role='complementary'], .sidebar, .menu, .nav, .advert, .ad, .comments, #comments, button, input, select").remove();

  const metaTitle =
    $('meta[property="og:title"]').attr("content") ||
    $('meta[name="twitter:title"]').attr("content") ||
    "";
  const docTitle = (metaTitle || $("title").first().text() || "").trim();
  const h1 = $("h1").first().text().trim();

  // Pick the densest readable container.
  const candidates = ["article", "main", "[role='main']", "body", "html"];
  let bestSel = "";
  let bestLen = 0;
  for (const sel of candidates) {
    const el = $(sel).first();
    if (el.length === 0) continue;
    let len = 0;
    el.find("p").each((_, p) => {
      len += $(p).text().trim().length;
    });
    if (len > bestLen) {
      bestLen = len;
      bestSel = sel;
    }
  }
  if (!bestSel || bestLen < 200) {
    throw extractError(
      "no_readable_content",
      "No readable article text was found on that page.",
      "The page may be JavaScript-rendered or a login wall. Pasting the page text always works.",
    );
  }
  const container = $(bestSel).first();

  // Split the container into sections at headings; accumulate text blocks.
  const rawSections: { title: string; paras: string[] }[] = [];
  let current = { title: h1 || docTitle || "Overview", paras: [] as string[] };
  const pushCurrent = () => {
    if (current.paras.some((p) => p.length > 0)) rawSections.push(current);
  };

  const container2 = container;
  container2.find("h1, h2, h3, p, li, blockquote, pre, dd").each((_, node) => {
    const el = $(node);
    if (el.parents("li").length > 0 && el.is("li")) return; // skip nested list items
    const tag = (el.get(0) as { tagName?: string }).tagName?.toLowerCase() ?? "";
    const text = el.text().replace(/\s+/g, " ").trim();
    if (/^h[1-3]$/.test(tag)) {
      if (text.length >= 2 && text.length <= 140) {
        pushCurrent();
        current = { title: text, paras: [] };
      }
      return;
    }
    if (tag === "li") {
      if (text.length >= 40 && text.length <= 600) current.paras.push(text);
      return;
    }
    if (text.length >= 60) current.paras.push(text);
  });
  pushCurrent();

  const sections = rawSections
    .map((s) => section(s.title, s.paras))
    .filter((s) => s.words >= 15)
    .slice(0, 40);

  if (sections.length === 0) {
    throw extractError(
      "no_readable_content",
      "The page text was too short to build study material from.",
      "Try a longer article or documentation page.",
    );
  }

  return {
    title: docTitle || h1 || hostname,
    sections,
    wordCount: sections.reduce((n, s) => n + s.words, 0),
  };
}

/* -------------------------------- pdf -------------------------------- */

export async function extractPdf(buffer: Buffer, fileName: string): Promise<ExtractResult> {
  let pdf: { text: string; numpages: number };
  try {
    pdf = await pdfParse(buffer);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const hint = /password|encrypted/i.test(msg)
      ? "This PDF is password-protected. Remove the password and upload it again."
      : /invalid|corrupt|parser/i.test(msg)
        ? "The file could not be parsed as a PDF. Make sure the upload is a valid PDF document."
        : "The PDF could not be read. Scanned image-only PDFs are not supported yet — try a text-based PDF.";
    throw extractError("pdf_parse_failed", `The PDF could not be processed. ${msg}`, hint);
  }

  const raw = pdf.text ?? "";
  if (words(raw) < 80) {
    throw extractError(
      "pdf_no_text",
      "No selectable text was found — this looks like a scanned document.",
      "Image-only PDFs need OCR, which isn’t available yet. Try a text-based PDF.",
    );
  }

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const headingRe =
    /^(?:\d+(\.\d+)*[.)]?\s+)?(?!.*[.!?]$)[A-Z][^.!?:]{2,70}$|^\d+(\.\d+)*\s+\S.{2,70}$/;
  const isHeading = (l: string) =>
    l.length >= 3 &&
    l.length <= 72 &&
    !/[.!?]$/.test(l) &&
    (headingRe.test(l) || l === l.toUpperCase());

  const rawSections: { title: string; paras: string[] }[] = [];
  let current: { title: string; paras: string[] } | null = null;
  let paraBuf: string[] = [];

  const flushPara = () => {
    if (paraBuf.length > 0) {
      const para = paraBuf.join(" ");
      if (words(para) >= 8) current?.paras.push(para);
      paraBuf = [];
    }
  };

  let firstTitle = "";
  for (const line of lines) {
    if (!firstTitle && line.length >= 8 && line.length <= 90 && isHeading(line)) {
      firstTitle = line;
    }
    if (isHeading(line) && words(line) <= 12) {
      flushPara();
      if (current && current.paras.length > 0) rawSections.push(current);
      current = { title: line, paras: [] };
    } else {
      paraBuf.push(line);
      if (words(paraBuf.join(" ")) >= 90) flushPara();
    }
  }
  flushPara();
  if (current && current.paras.length > 0) rawSections.push(current);

  let sections = rawSections
    .map((s) => section(s.title, s.paras))
    .filter((s) => s.words >= 20)
    .slice(0, 60);

  if (sections.length < 2) {
    // Fall back to page-range chunks.
    sections = [];
    const pageChunks = chunkText(raw, 650);
    pageChunks.forEach((chunk, i) => {
      const from = i * 650 === 0 ? 1 : i * 650;
      sections.push(section(`Pages ${Math.max(1, from)}–${(i + 1) * 2}`, [chunk]));
    });
  }

  return {
    title: firstTitle || fileName.replace(/\.pdf$/i, ""),
    sections,
    wordCount: sections.reduce((n, s) => n + s.words, 0),
    pageCount: pdf.numpages,
  };
}

/* -------------------------- pasted text -------------------------- */

export function extractText(raw: string, fallbackTitle = "Pasted text"): ExtractResult {
  const lines = raw.split(/\r?\n/);
  const rawSections: { title: string; paras: string[] }[] = [];
  let current: { title: string; paras: string[] } = { title: "Overview", paras: [] };
  let paraBuf: string[] = [];

  // A short first line without terminal punctuation is the document title.
  const firstLine = lines.find((l) => l.trim().length > 0)?.trim() ?? "";
  const docTitle =
    firstLine.length >= 3 && firstLine.length <= 80 && !/[.!?]$/.test(firstLine)
      ? firstLine
      : undefined;

  const flush = () => {
    if (paraBuf.length > 0) {
      current.paras.push(paraBuf.join(" "));
      paraBuf = [];
    }
  };

  let skippedDocTitle = false;
  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      flush();
      continue;
    }
    if (docTitle && !skippedDocTitle && t === docTitle) {
      skippedDocTitle = true;
      continue;
    }
    const isMdHeading = /^#{1,3}\s+/.test(t);
    const isPlainHeading =
      t.length <= 80 &&
      !/[.!?]$/.test(t) &&
      current.paras.length + paraBuf.length > 0;
    if (isMdHeading || isPlainHeading) {
      flush();
      if (current.paras.length > 0) rawSections.push(current);
      current = { title: t.replace(/^#{1,3}\s+/, ""), paras: [] };
    } else {
      paraBuf.push(t);
    }
  }
  flush();
  if (current.paras.length > 0) rawSections.push(current);

  const sections = rawSections
    .map((s) => section(s.title, s.paras))
    .filter((s) => s.words >= 10)
    .slice(0, 40);

  if (sections.length === 0) {
    throw extractError(
      "text_too_short",
      "There wasn’t enough text to structure.",
      "Paste at least a few paragraphs of learning material.",
    );
  }

  return {
    title: docTitle ?? firstWordsSafeTitle(raw, fallbackTitle),
    sections,
    wordCount: sections.reduce((n, s) => n + s.words, 0),
  };
}

function firstWordsSafeTitle(text: string, fallback: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const firstSentence = clean.split(/(?<=[.!?])\s/)[0] ?? clean;
  const t = firstSentence.trim();
  return t.length > 60 ? t.slice(0, 57) + "…" : t || fallback;
}

/* ------------------------------ utils ------------------------------ */

function chunkText(text: string, wordsPerChunk: number): string[] {
  const all = text.split(/\s+/);
  const chunks: string[] = [];
  for (let i = 0; i < all.length; i += wordsPerChunk) {
    chunks.push(all.slice(i, i + wordsPerChunk).join(" "));
  }
  return chunks;
}

export function extractError(
  code: string,
  message: string,
  hint?: string,
): Error & { code: string; hint?: string } {
  const e = new Error(message) as Error & { code: string; hint?: string };
  e.code = code;
  e.hint = hint;
  return e;
}

export function isExtractError(err: unknown): err is Error & { code: string; hint?: string } {
  return err instanceof Error && typeof (err as { code?: unknown }).code === "string";
}
