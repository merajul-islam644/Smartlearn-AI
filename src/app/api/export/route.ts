import { readDb } from "@/lib/db";
import { withUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

/** Data export (spec §12 Account: data export). Returns everything that
 * belongs to the signed-in user as a downloadable JSON document. */
export async function GET() {
  return withUser(async (user) => {
    const db = readDb();
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: { name: user.name, email: user.email, preferences: user.preferences, createdAt: user.createdAt },
      sources: db.sources.filter((s) => s.userId === user.id),
      items: db.items.filter((i) => i.userId === user.id),
      reviews: db.reviews.filter((r) => r.userId === user.id),
      studySessions: db.studySessions.filter((s) => s.userId === user.id),
    };
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="smartlearn-export-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  });
}
