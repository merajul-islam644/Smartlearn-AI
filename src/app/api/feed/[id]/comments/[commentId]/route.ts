import { readDb, saveDb } from "@/lib/db";
import { apiError, json, withUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; commentId: string }> };

/** Delete a comment — only its author can. */
export async function DELETE(_req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id, commentId } = await params;
    const db = readDb();
    const post = db.posts.find((p) => p.id === id);
    if (!post) return apiError(404, "Post not found.", undefined, "not_found");
    const comment = post.comments.find((c) => c.id === commentId);
    if (!comment) return apiError(404, "Comment not found.", undefined, "not_found");
    if (comment.userId !== user.id) {
      return apiError(403, "You can only delete your own comments.", undefined, "forbidden");
    }
    post.comments = post.comments.filter((c) => c.id !== commentId);
    saveDb(db);
    return json({ ok: true });
  });
}
