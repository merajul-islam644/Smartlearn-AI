import { readDb, saveDb } from "@/lib/db";
import { json, withUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  return withUser(async (user) => {
    const db = readDb();
    const events = db.events
      .filter((e) => e.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30);
    const unread = events.filter((e) => !e.read).length;
    return json({ events, unread });
  });
}

export async function PATCH() {
  return withUser(async (user) => {
    const db = readDb();
    db.events = db.events.map((e) => (e.userId === user.id ? { ...e, read: true } : e));
    saveDb(db);
    return json({ ok: true });
  });
}
