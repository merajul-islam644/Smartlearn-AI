import { deleteSourceFile } from "@/lib/files";
import { readDb, reapStaleProcessing, saveDb, userSource } from "@/lib/db";
import { apiError, badFields, json, readJson, withUser } from "@/lib/api-helpers";
import { startProcessing } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    reapStaleProcessing(db);
    const source = userSource(db, user.id, id);
    if (!source) return apiError(404, "Source not found.", undefined, "not_found");
    return json({ source });
  });
}

export async function PATCH(req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const source = userSource(db, user.id, id);
    if (!source) return apiError(404, "Source not found.", undefined, "not_found");

    const body = await readJson<{ title?: string; includedSectionIds?: string[]; action?: "cancel" }>(req);
    if (body?.action === "cancel") {
      if (["queued", "extracting", "structuring"].includes(source.processingStatus)) {
        source.processingStatus = "cancelled";
        source.updatedAt = new Date().toISOString();
        saveDb(db);
      }
      return json({ source });
    }
    if (typeof body?.title === "string") {
      if (body.title.trim().length === 0) return badFields("The title can’t be empty.");
      source.title = body.title.trim();
    }
    if (Array.isArray(body?.includedSectionIds)) {
      const valid = new Set((source.sections ?? []).map((s) => s.id));
      const chosen = body.includedSectionIds.filter((sid) => valid.has(sid));
      if (chosen.length === 0) {
        return badFields("Keep at least one section selected.", "Generation needs some source content.");
      }
      source.includedSectionIds = chosen;
    }
    source.updatedAt = new Date().toISOString();
    saveDb(db);
    return json({ source });
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const source = userSource(db, user.id, id);
    if (!source) return apiError(404, "Source not found.", undefined, "not_found");
    db.sources = db.sources.filter((s) => s.id !== id);
    // Deleting a source does NOT delete generated items — they keep a
    // reference to the original title (spec §6.11: explain consequences).
    const linked = db.items.filter((i) => i.sourceId === id).length;
    db.items = db.items.map((i) => (i.sourceId === id ? { ...i, sourceId: undefined } : i));
    saveDb(db);
    deleteSourceFile(id);
    return json({ ok: true, detachedItems: linked });
  });
}

/** Retry processing (spec §6.3, §8.15). */
export async function POST(_req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const source = userSource(db, user.id, id);
    if (!source) return apiError(404, "Source not found.", undefined, "not_found");

    db.sources = db.sources.map((s) =>
      s.id === id
        ? {
            ...s,
            processingStatus: "queued",
            error: undefined,
            sections: undefined,
            includedSectionIds: undefined,
            wordCount: 0,
            pageCount: undefined,
            updatedAt: new Date().toISOString(),
          }
        : s,
    );
    saveDb(db);
    startProcessing(id);
    return json({ ok: true });
  });
}
