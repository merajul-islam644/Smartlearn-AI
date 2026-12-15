import fs from "node:fs";
import path from "node:path";

/* Uploaded PDFs and pasted text are stored as files under data/uploads and
   referenced from the source record — large content never lives inside the
   store rows (spec §12). */

const UPLOAD_DIR = process.env.DATA_DIR
  ? path.join(path.resolve(process.env.DATA_DIR), "uploads")
  : path.join(process.cwd(), "data", "uploads");

function safeName(id: string): string {
  return id.replace(/[^a-zA-Z0-9-]/g, "");
}

export function saveSourceFile(sourceId: string, data: Buffer): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, safeName(sourceId)), data);
}

export function loadSourceFile(sourceId: string): Buffer | null {
  try {
    return fs.readFileSync(path.join(UPLOAD_DIR, safeName(sourceId)));
  } catch {
    return null;
  }
}

export function deleteSourceFile(sourceId: string): void {
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, safeName(sourceId)));
  } catch {
    // already gone
  }
}

/* ------------------------- newsfeed media ------------------------- */

const MEDIA_NAME_RE = /^feed_[a-zA-Z0-9-]+\.(mp4|webm|mov|m4v|jpg|jpeg|png|webp|gif)$/;

export function saveFeedMedia(postId: string, ext: string, data: Buffer): string {
  const cleanExt = ext.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
  const name = `feed_${safeName(postId)}.${cleanExt}`;
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, name), data);
  return name;
}

export function loadFeedMedia(fileName: string): Buffer | null {
  if (!MEDIA_NAME_RE.test(fileName)) return null; // path traversal guard
  try {
    return fs.readFileSync(path.join(UPLOAD_DIR, fileName));
  } catch {
    return null;
  }
}

export function mediaContentType(fileName: string): string {
  if (fileName.endsWith(".webm")) return "video/webm";
  if (fileName.endsWith(".mov")) return "video/quicktime";
  if (fileName.endsWith(".m4v")) return "video/x-m4v";
  if (fileName.endsWith(".png")) return "image/png";
  if (fileName.endsWith(".webp")) return "image/webp";
  if (fileName.endsWith(".gif")) return "image/gif";
  if (fileName.endsWith(".jpg") || fileName.endsWith(".jpeg")) return "image/jpeg";
  return "video/mp4";
}

export function deleteFeedMedia(postId: string): void {
  const stem = `feed_${safeName(postId)}.`;
  try {
    for (const f of fs.readdirSync(UPLOAD_DIR)) {
      if (f.startsWith(stem)) fs.unlinkSync(path.join(UPLOAD_DIR, f));
    }
  } catch {
    // nothing to clean
  }
}
