import { readDb, saveDb } from "@/lib/db";
import { apiError, json, withUser } from "@/lib/api-helpers";
import { deleteFeedMedia } from "@/lib/files";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Delete a post — only its author can. The uploaded video is removed too;
 * comments are not recoverable. The UI confirms before calling this. */
export async function DELETE(_req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const post = db.posts.find((p) => p.id === id);
    if (!post) return apiError(404, "Post not found.", undefined, "not_found");
    if (post.userId !== user.id) {
      return apiError(403, "You can only delete your own posts.", undefined, "forbidden");
    }
    db.posts = db.posts.filter((p) => p.id !== id);
    saveDb(db);
    if (post.media?.kind === "video" || post.media?.kind === "image") deleteFeedMedia(post.id);
    return json({ ok: true });
  });
}
