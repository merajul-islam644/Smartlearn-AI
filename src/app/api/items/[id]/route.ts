import { readDb, saveDb, userItem } from "@/lib/db";
import { apiError, badFields, json, readJson, withUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const item = userItem(db, user.id, id);
    if (!item) return apiError(404, "Item not found.", undefined, "not_found");
    return json({ item });
  });
}

export async function PATCH(req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const item = userItem(db, user.id, id);
    if (!item) return apiError(404, "Item not found.", undefined, "not_found");

    const body = await readJson<{
      title?: string;
      favorite?: boolean;
      status?: "saved" | "archived";
    }>(req);

    if (typeof body?.title === "string") {
      if (body.title.trim().length === 0) return badFields("The title can’t be empty.");
      item.title = body.title.trim();
    }
    if (typeof body?.favorite === "boolean") item.favorite = body.favorite;
    if (body?.status === "saved" || body?.status === "archived") {
      // Drafts become permanent only via an explicit save (spec §6.5).
      item.status = body.status;
    }
    item.updatedAt = new Date().toISOString();
    saveDb(db);
    return json({ item });
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const item = userItem(db, user.id, id);
    if (!item) return apiError(404, "Item not found.", undefined, "not_found");
    db.items = db.items.filter((i) => i.id !== id);
    // Reviews and session history for this item are removed too — the
    // confirmation dialog in the UI explains this before it happens.
    db.reviews = db.reviews.filter((r) => r.itemId !== id);
    db.studySessions = db.studySessions.filter((s) => s.itemId !== id);
    saveDb(db);
    return json({ ok: true });
  });
}
