import { newId, readDb, saveDb, userItem } from "@/lib/db";
import { apiError, badFields, json, readJson, withUser } from "@/lib/api-helpers";
import { freshSched } from "@/lib/schedule";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Add a card manually (spec §6.5 preview actions). */
export async function POST(req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const item = userItem(db, user.id, id);
    if (!item || item.type !== "deck" || !item.cards) {
      return apiError(404, "Deck not found.", undefined, "not_found");
    }
    const body = await readJson<{ front?: string; back?: string }>(req);
    const front = body?.front?.trim() ?? "";
    const back = body?.back?.trim() ?? "";
    if (front.length < 2) return badFields("Write the front of the card (the prompt).");
    if (back.length < 1) return badFields("Write the back of the card (the answer).");
    if (front.length > 400 || back.length > 600) {
      return badFields("Cards work best short.", "Front: up to 400 characters. Back: up to 600.");
    }

    const card = {
      id: newId(),
      front,
      back,
      kind: "manual" as const,
      status: "new" as const,
      sched: freshSched(),
    };
    item.cards.push(card);
    item.updatedAt = new Date().toISOString();
    saveDb(db);
    return json({ card }, 201);
  });
}
