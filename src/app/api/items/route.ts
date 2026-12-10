import { newId, readDb, saveDb, userItem } from "@/lib/db";
import { apiError, json, withUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return withUser(async (user) => {
    const url = new URL(req.url);
    const status = url.searchParams.get("status"); // saved | draft | all
    const type = url.searchParams.get("type");
    const db = readDb();
    let items = db.items.filter((i) => i.userId === user.id);
    if (status && status !== "all") items = items.filter((i) => i.status === status);
    if (type && type !== "all") items = items.filter((i) => i.type === type);
    return json({ items });
  });
}

/** Duplicate a saved item (spec §6.11 actions). Content is preserved but
 * study progress restarts, so the copy can be studied independently. */
export async function POST(req: Request) {
  return withUser(async (user) => {
    const body = (await req.json().catch(() => null)) as { itemId?: string } | null;
    if (!body?.itemId) return apiError(422, "Choose an item to duplicate.");
    const db = readDb();
    const original = userItem(db, user.id, body.itemId);
    if (!original) return apiError(404, "Item not found.", undefined, "not_found");

    const now = new Date().toISOString();
    const copy = structuredClone(original);
    copy.id = newId();
    copy.title = `${original.title} (copy)`;
    copy.status = "saved";
    copy.favorite = false;
    copy.lastStudiedAt = undefined;
    copy.createdAt = now;
    copy.updatedAt = now;
    if (copy.cards) {
      copy.cards = copy.cards.map((c) => ({
        ...c,
        id: newId(),
        status: "new",
        sched: { intervalDays: 0, ease: 2.5, reps: 0, lapses: 0, dueAt: now },
      }));
    }
    db.items.push(copy);
    saveDb(db);
    return json({ item: copy }, 201);
  });
}
