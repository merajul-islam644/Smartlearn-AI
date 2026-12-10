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
