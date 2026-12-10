import { pushEvent, readDb, saveDb } from "./db";
import { extractError, extractPdf, extractText, extractWebsite, isExtractError } from "./extract";
import { aiAvailable, aiOutline } from "./ai";
import type { Source } from "./types";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* Source ingestion runs as background work with persistent status (spec §6.3,
   §13 architecture principles). The client polls; navigation/refresh never
   loses the state because status lives in the store, not in the page. */

export function startProcessing(sourceId: string): void {
  void processSource(sourceId);
}

export async function processSource(sourceId: string): Promise<void> {
  const db = readDb();
  const source = db.sources.find((s) => s.id === sourceId);
  if (!source) return;
  const sourceRef = source; // typed alias for helpers below

  try {
    // Stage 1 — extraction
    setStatus(db, sourceRef, "extracting");
    const extracted = await runExtraction(sourceRef);

    // Stage 2 — structuring
    setStatus(db, sourceRef, "structuring");
    if (extracted.sections.length === 0) {
      throw extractError(
        "no_readable_content",
        "No usable content was found in this source.",
        "Try a different page or document.",
      );
    }
    await wait(400); // let the structuring stage register visually

    // Best-effort cancellation: if the learner cancelled meanwhile, don't
    // overwrite their choice with a ready state.
    const latest = readDb().sources.find((s) => s.id === sourceId);
    if (latest?.processingStatus === "cancelled") return;

    db.sources = db.sources.map((s) =>
      s.id === sourceId
        ? {
            ...s,
            processingStatus: "ready",
            title: extracted.title,
            sections: extracted.sections,
            includedSectionIds: extracted.sections.map((sec) => sec.id),
            wordCount: extracted.wordCount,
            pageCount: extracted.pageCount,
            error: undefined,
            updatedAt: new Date().toISOString(),
          }
        : s,
    );
    pushEvent(db, {
      userId: sourceRef.userId,
      kind: "source-ready",
      title: "Source ready",
      body: `“${extracted.title}” was processed successfully.`,
      href: `/library/sources/${sourceId}`,
    });
    saveDb(db);
  } catch (err) {
    const known = isExtractError(err);
    const db2 = readDb();
    db2.sources = db2.sources.map((s) =>
      s.id === sourceId
        ? {
            ...s,
            processingStatus: "failed",
            error: {
              code: known ? err.code : "unexpected_error",
              message: known ? err.message : "Something went wrong while processing.",
              hint: known
                ? err.hint
                : "Retry the source. If it keeps failing, try a different source type.",
            },
            updatedAt: new Date().toISOString(),
          }
        : s,
    );
    pushEvent(db2, {
      userId: sourceRef.userId,
      kind: "source-failed",
      title: "Processing failed",
      body: `“${sourceRef.title}” could not be processed.`,
      href: `/library/sources/${sourceId}`,
    });
    saveDb(db2);
  }
}

function setStatus(db: ReturnType<typeof readDb>, source: Source, status: Source["processingStatus"]): void {
  db.sources = db.sources.map((s) =>
    s.id === source.id ? { ...s, processingStatus: status, updatedAt: new Date().toISOString() } : s,
  );
  saveDb(db);
}

async function runExtraction(source: Source): Promise<{
  title: string;
  sections: import("./types").SourceSection[];
  wordCount: number;
  pageCount?: number;
}> {
  switch (source.type) {
    case "website":
      return extractWebsite(source.originalUrl!);
    case "pdf": {
      const { loadSourceFile } = await import("./files");
      const buffer = loadSourceFile(source.id);
      if (!buffer) {
        throw extractError(
          "file_missing",
          "The uploaded file is no longer available on the server.",
          "Upload the PDF again.",
        );
      }
      return extractPdf(buffer, source.fileName ?? "document.pdf");
    }
    case "text": {
      const { loadSourceFile } = await import("./files");
      const raw = loadSourceFile(source.id)?.toString("utf8");
      if (!raw) throw extractError("file_missing", "The pasted text is no longer available.", "Paste it again.");
      return extractText(raw, source.title);
    }
    case "topic": {
      if (!aiAvailable()) {
        throw extractError(
          "ai_not_configured",
          "Creating material from a topic needs an AI provider.",
          "This deployment has no AI provider configured. Start from a website, PDF, or pasted text instead — those don’t need one.",
        );
      }
      return aiOutline(source.title, source.topicObjective, source.topicLevel);
    }
  }
}
