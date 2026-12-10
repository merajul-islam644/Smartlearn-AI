import { newId, readDb, saveDb } from "@/lib/db";
import { apiError, badFields, json, readJson, withUser } from "@/lib/api-helpers";
import { saveSourceFile } from "@/lib/files";
import { startProcessing } from "@/lib/pipeline";
import { firstWordsSafe } from "@/lib/shared";
import type { Source, SourceType } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 20 * 1024 * 1024;

export async function GET() {
  return withUser(async (user) => {
    const db = readDb();
    const sources = db.sources
      .filter((s) => s.userId === user.id)
      .map(({ sections: _sections, ...rest }) => rest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return json({ sources });
  });
}

export async function POST(req: Request) {
  return withUser(async (user) => {
    const db = readDb();
    const contentType = req.headers.get("content-type") ?? "";
    const now = new Date().toISOString();
    let source: Source;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return badFields("Choose a PDF to upload.");
      if (file.size === 0) return badFields("That file is empty.");
      if (file.size > MAX_PDF_BYTES) {
        return apiError(413, "That file is over the 20 MB limit.", "Split the PDF or compress it, then upload again.", "file_too_large");
      }
      const name = file.name || "document.pdf";
      if (!/\.pdf$/i.test(name) && file.type !== "application/pdf") {
        return badFields("Only PDF files are supported here.", "Export or print your document to PDF first.");
      }
      const id = newId();
      const buffer = Buffer.from(await file.arrayBuffer());
      saveSourceFile(id, buffer);
      source = {
        id,
        userId: user.id,
        type: "pdf",
        title: name.replace(/\.pdf$/i, ""),
        fileName: name,
        processingStatus: "queued",
        wordCount: 0,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      const body = await readJson<{
        type?: SourceType;
        url?: string;
        text?: string;
        topic?: string;
        objective?: string;
        level?: string;
      }>(req);

      if (body?.type === "website") {
        const url = (body.url ?? "").trim();
        if (!/^https?:\/\/[^\s]+\.[^\s]{2,}/i.test(url)) {
          return badFields("Enter a full website URL.", "Include https:// — for example https://example.com/article");
        }
        source = {
          id: newId(),
          userId: user.id,
          type: "website",
          title: url,
          originalUrl: url,
          processingStatus: "queued",
          wordCount: 0,
          createdAt: now,
          updatedAt: now,
        };
      } else if (body?.type === "text") {
        const text = (body.text ?? "").trim();
        if (text.length < 200) {
          return badFields(
            "Paste a bit more text first.",
            "At least a few paragraphs are needed to build study material.",
          );
        }
        const id = newId();
        saveSourceFile(id, Buffer.from(text, "utf8"));
        source = {
          id,
          userId: user.id,
          type: "text",
          title: firstWordsSafe(text),
          processingStatus: "queued",
          wordCount: 0,
          createdAt: now,
          updatedAt: now,
        };
      } else if (body?.type === "topic") {
        const topic = (body.topic ?? "").trim();
        if (topic.length < 3) return badFields("Name the topic you want to learn.");
        source = {
          id: newId(),
          userId: user.id,
          type: "topic",
          title: topic,
          topicObjective: body.objective?.trim() || undefined,
          topicLevel: body.level || undefined,
          processingStatus: "queued",
          wordCount: 0,
          createdAt: now,
          updatedAt: now,
        };
      } else {
        return badFields("Choose a source type.");
      }
    }

    db.sources.push(source);
    saveDb(db);
    startProcessing(source.id);
    return json({ source: { ...source, sections: undefined } }, 201);
  });
}
