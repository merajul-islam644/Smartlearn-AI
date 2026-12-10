import { readDb, saveDb, userItem } from "@/lib/db";
import { apiError, badFields, json, readJson, withUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; cardId: string }> };

export async function PATCH(req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id, cardId } = await params;
    const db = readDb();
    const item = userItem(db, user.id, id);
    if (!item || !item.cards) return apiError(404, "Deck not found.", undefined, "not_found");
    const card = item.cards.find((c) => c.id === cardId);
    if (!card) return apiError(404, "Card not found.", undefined, "not_found");

    const body = await readJson<{ front?: string; back?: string }>(req);
    if (typeof body?.front === "string") {
      if (body.front.trim().length < 2) return badFields("The front can’t be empty.");
      card.front = body.front.trim();
    }
    if (typeof body?.back === "string") {
      if (body.back.trim().length < 1) return badFields("The back can’t be empty.");
      card.back = body.back.trim();
    }
    item.updatedAt = new Date().toISOString();
    saveDb(db);
    return json({ card });
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id, cardId } = await params;
    const db = readDb();
    const item = userItem(db, user.id, id);
    if (!item || !item.cards) return apiError(404, "Deck not found.", undefined, "not_found");
    const before = item.cards.length;
    item.cards = item.cards.filter((c) => c.id !== cardId);
    if (item.cards.length === before) return apiError(404, "Card not found.", undefined, "not_found");
    item.updatedAt = new Date().toISOString();
    saveDb(db);
    return json({ ok: true, cardCount: item.cards.length });
  });
}
