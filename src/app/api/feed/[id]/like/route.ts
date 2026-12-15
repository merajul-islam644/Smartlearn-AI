import { readDb, saveDb } from "@/lib/db";
import { apiError, json, withUser } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Toggle the session user's like on a post. */
export async function POST(_req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const post = db.posts.find((p) => p.id === id);
    if (!post) return apiError(404, "Post not found.", undefined, "not_found");

    const liked = post.likes.includes(user.id);
    post.likes = liked ? post.likes.filter((uid) => uid !== user.id) : [...post.likes, user.id];
    saveDb(db);
    return json({ liked: !liked, likeCount: post.likes.length });
  });
}
