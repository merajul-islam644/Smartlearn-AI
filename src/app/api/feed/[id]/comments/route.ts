import { newId, readDb, saveDb } from "@/lib/db";
import { apiError, badFields, json, readJson, withUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const body = await readJson<{ text?: string }>(req);
    const text = body?.text?.trim() ?? "";
    if (text.length === 0) return badFields("Write a comment first.");
    if (text.length > 500) return badFields("Keep comments under 500 characters.");

    const db = readDb();
    const post = db.posts.find((p) => p.id === id);
    if (!post) return apiError(404, "Post not found.", undefined, "not_found");

    const comment = {
      id: newId(),
      userId: user.id,
      authorName: user.name,
      text,
      createdAt: new Date().toISOString(),
    };
    post.comments.push(comment);
    saveDb(db);
    return json({ comment }, 201);
  });
}
