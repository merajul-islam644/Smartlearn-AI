import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type {
  AppEvent,
  Db,
  FeedPost,
  FlashcardReview,
  LibraryItem,
  Source,
  StudySession,
  User,
} from "./types";

/* MVP persistence: a JSON file store with the same shapes as the spec §12
   data model. Swapping to PostgreSQL + Prisma/Drizzle later means replacing
   this module only — route handlers and UI read/write these entities. */

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

function emptyDb(): Db {
  return {
    users: [],
    sessions: [],
    sources: [],
    items: [],
    reviews: [],
    studySessions: [],
    events: [],
    posts: [],
  };
}

let cache: Db | null = null;

export function readDb(): Db {
  if (cache) return cache;
  // A concurrent writer may hold the file mid-rename; retry briefly rather
  // than treating real user data as absent — a silent empty fallback could
  // wipe the store on the next save.
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      if (!fs.existsSync(DB_FILE)) break;
      const raw = fs.readFileSync(DB_FILE, "utf8");
      cache = { ...emptyDb(), ...(JSON.parse(raw) as Db) };
      return cache;
    } catch (err) {
      if (attempt === 3) {
        console.error("[db] Failed to read the data store:", err);
        throw new Error(
          "The data store could not be read. Start with a fresh data directory or restore data/db.json.",
        );
      }
      const waitMs = 25 * (attempt + 1);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waitMs);
    }
  }
  cache = emptyDb();
  return cache;
}

export function saveDb(db: Db): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DB_FILE);
  cache = db;
}

export function newId(): string {
  return randomUUID();
}

/* ------------------------------ helpers ------------------------------ */

export function findUserByEmail(db: Db, email: string): User | undefined {
  const e = email.trim().toLowerCase();
  return db.users.find((u) => u.email === e);
}

export function findUser(db: Db, id: string): User | undefined {
  return db.users.find((u) => u.id === id);
}

/* Every read below enforces user ownership (spec §13: enforce ownership on
   every resource). Route handlers always pass the session user's id. */

export function userSource(db: Db, userId: string, id: string): Source | undefined {
  return db.sources.find((s) => s.id === id && s.userId === userId);
}

export function userItem(db: Db, userId: string, id: string): LibraryItem | undefined {
  return db.items.find((i) => i.id === id && i.userId === userId);
}

export function pushEvent(db: Db, event: Omit<AppEvent, "id" | "createdAt" | "read">): AppEvent {
  const e: AppEvent = {
    ...event,
    id: newId(),
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.events.push(e);
  return e;
}

export function recordReview(
  db: Db,
  review: Omit<FlashcardReview, "id">,
): FlashcardReview {
  const r: FlashcardReview = { ...review, id: newId() };
  db.reviews.push(r);
  return r;
}

export function recordSession(
  db: Db,
  s: Omit<StudySession, "id">,
): StudySession {
  const row: StudySession = { ...s, id: newId() };
  db.studySessions.push(row);
  return row;
}

/** Housekeeping: sources stuck in processing (e.g. server restarted) become
 * failed with an actionable message instead of spinning forever (spec §8.13). */
export function reapStaleProcessing(db: Db): void {
  const cutoff = Date.now() - 5 * 60 * 1000;
  let dirty = false;
  for (const s of db.sources) {
    const active =
      s.processingStatus === "queued" ||
      s.processingStatus === "extracting" ||
      s.processingStatus === "structuring";
    if (active && new Date(s.updatedAt).getTime() < cutoff) {
      s.processingStatus = "failed";
      s.error = {
        code: "processing_interrupted",
        message: "Processing was interrupted before it finished.",
        hint: "Retry the source to extract it again.",
      };
      s.updatedAt = new Date().toISOString();
      dirty = true;
    }
  }
  if (dirty) saveDb(db);
}
