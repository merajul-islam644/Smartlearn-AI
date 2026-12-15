import { newId, readDb, saveDb } from "@/lib/db";
import { apiError, badFields, json, withUser } from "@/lib/api-helpers";
import { saveFeedMedia } from "@/lib/files";
import type { FeedPost } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_VIDEO_EXT = new Set(["mp4", "webm", "mov", "m4v"]);
const ALLOWED_IMAGE_EXT = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

function extractYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/,
    /(?:youtu\.be\/)([\w-]{11})/,
    /(?:youtube\.com\/shorts\/)([\w-]{11})/,
    /(?:youtube\.com\/embed\/)([\w-]{11})/,
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m) return m[1];
  }
  if (/^[\w-]{11}$/.test(url)) return url; // bare id
  return null;
}

export async function GET() {
  return withUser(async (user) => {
    const db = readDb();
    const posts = [...db.posts]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({
        ...p,
        likedByMe: p.likes.includes(user.id),
        likeCount: p.likes.length,
      }));
    return json({ posts });
  });
}

/** Create a post: multipart with optional video, or JSON with optional
 * YouTube link. Text-only posts are fine too. */
export async function POST(req: Request) {
  return withUser(async (user) => {
    const db = readDb();
    const contentType = req.headers.get("content-type") ?? "";
    const now = new Date().toISOString();
    let post: FeedPost;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const text = String(form.get("text") ?? "").trim();
      const youtubeUrl = String(form.get("youtubeUrl") ?? "").trim();
      const file = form.get("file");

      let media: FeedPost["media"];
      if (file instanceof File && file.size > 0) {
        const ext = (file.name.match(/\.(\w+)$/)?.[1] ?? "").toLowerCase();
        const isVideo = ALLOWED_VIDEO_EXT.has(ext) || file.type.startsWith("video/");
        const isImage = ALLOWED_IMAGE_EXT.has(ext) || file.type.startsWith("image/");
        if (!isVideo && !isImage) {
          return badFields("Only photos (jpg, png, webp, gif) and videos (mp4, webm, mov) can be posted here.");
        }
        if (isVideo && file.size > MAX_VIDEO_BYTES) {
          return apiError(413, "That video is over the 100 MB limit.", "Trim or compress the video, then upload again.", "file_too_large");
        }
        if (isImage && file.size > MAX_IMAGE_BYTES) {
          return apiError(413, "That photo is over the 10 MB limit.", "Export a smaller copy, then upload again.", "file_too_large");
        }
        const id = newId();
        const mediaKind: FeedPost["media"] = { kind: isVideo ? "video" : "image" };
        if (isVideo) {
          const storedExt = ALLOWED_VIDEO_EXT.has(ext) ? ext : "mp4";
          mediaKind.src = saveFeedMedia(id, storedExt, Buffer.from(await file.arrayBuffer()));
        } else {
          const storedExt = ext === "jpeg" ? "jpg" : ALLOWED_IMAGE_EXT.has(ext) ? ext : "png";
          mediaKind.src = saveFeedMedia(id, storedExt, Buffer.from(await file.arrayBuffer()));
        }
        media = mediaKind;
        post = {
          id,
          userId: user.id,
          authorName: user.name,
          text,
          media,
          likes: [],
          comments: [],
          createdAt: now,
        };
      } else if (youtubeUrl) {
        const youtubeId = extractYouTubeId(youtubeUrl);
        if (!youtubeId) {
          return badFields("That doesn’t look like a YouTube link.", "Paste a normal youtube.com/watch or youtu.be link.");
        }
        post = {
          id: newId(),
          userId: user.id,
          authorName: user.name,
          text,
          media: { kind: "youtube", youtubeId },
          likes: [],
          comments: [],
          createdAt: now,
        };
      } else {
        if (text.length === 0) return badFields("Write something first, or attach a video.");
        post = {
          id: newId(),
          userId: user.id,
          authorName: user.name,
          text,
          likes: [],
          comments: [],
          createdAt: now,
        };
      }
      if (text.length > 2000) {
        return badFields("Keep posts under 2000 characters.");
      }
    } else {
      // JSON fallback: text and/or YouTube link
      let body: { text?: string; youtubeUrl?: string } | null = null;
      try {
        body = (await req.json()) as { text?: string; youtubeUrl?: string } | null;
      } catch {
        return badFields("Invalid request.");
      }
      const text = body?.text?.trim() ?? "";
      const youtubeId = body?.youtubeUrl ? extractYouTubeId(body.youtubeUrl.trim()) : null;
      if (body?.youtubeUrl && !youtubeId) {
        return badFields("That doesn’t look like a YouTube link.");
      }
      if (text.length === 0 && !youtubeId) return badFields("Write something first, or attach a video.");
      if (text.length > 2000) return badFields("Keep posts under 2000 characters.");
      post = {
        id: newId(),
        userId: user.id,
        authorName: user.name,
        text,
        media: youtubeId ? { kind: "youtube", youtubeId } : undefined,
        likes: [],
        comments: [],
        createdAt: now,
      };
    }

    db.posts.push(post);
    saveDb(db);
    return json({ post: { ...post, likedByMe: false, likeCount: 0 } }, 201);
  });
}
