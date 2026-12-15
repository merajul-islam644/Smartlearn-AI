/* Data model adapted from spec §12 for the MVP JSON store.
   Relationships and ownership fields match the spec so the store can be
   swapped for PostgreSQL + Prisma/Drizzle without touching route logic. */

export type SourceType = "website" | "pdf" | "text" | "topic";

export type SourceStatus =
  | "queued"
  | "extracting"
  | "structuring"
  | "ready"
  | "failed"
  | "cancelled";

export interface SourceSection {
  id: string;
  title: string;
  paragraphs: string[];
  words: number;
}

export interface Source {
  id: string;
  userId: string;
  type: SourceType;
  title: string;
  originalUrl?: string;
  fileName?: string;
  processingStatus: SourceStatus;
  error?: { code: string; message: string; hint?: string };
  sections?: SourceSection[];
  includedSectionIds?: string[];
  wordCount: number;
  pageCount?: number;
  topicObjective?: string;
  topicLevel?: string;
  createdAt: string;
  updatedAt: string;
}

export type ItemStatus = "draft" | "saved" | "archived";
export type ItemType = "deck" | "notes";
export type Difficulty = "beginner" | "intermediate" | "advanced" | "match";

export interface Sched {
  intervalDays: number;
  ease: number;
  reps: number;
  lapses: number;
  dueAt: string;
  lastRatedAt?: string;
}

export type CardStatus = "new" | "learning" | "review" | "mastered";

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  kind: "definition" | "cloze" | "recall" | "manual";
  sourceReference?: string;
  status: CardStatus;
  sched: Sched;
}

export interface NotesSection {
  title: string;
  bullets: string[];
}

export interface GenerateConfig {
  output: ItemType;
  difficulty: Difficulty;
  amount: "short" | "balanced" | "comprehensive";
  cardCount?: number;
  style?: "definition" | "qa" | "scenario";
  explanation?: "brief" | "detailed";
  language?: string;
}

export interface LibraryItem {
  id: string;
  userId: string;
  sourceId?: string;
  sourceTitle?: string;
  type: ItemType;
  title: string;
  status: ItemStatus;
  favorite: boolean;
  difficulty: Difficulty;
  config?: GenerateConfig;
  cards?: Flashcard[];
  notes?: { summary: string[]; sections: NotesSection[] };
  lastStudiedAt?: string;
  generator?: "extractive" | "llm";
  createdAt: string;
  updatedAt: string;
}

export type Rating = "again" | "hard" | "good" | "easy";

export interface FlashcardReview {
  id: string;
  userId: string;
  itemId: string;
  cardId: string;
  rating: Rating;
  reviewedAt: string;
  nextReviewAt: string;
}

export interface StudySession {
  id: string;
  userId: string;
  itemId: string;
  startedAt: string;
  endedAt: string;
  seconds: number;
  reviewed: number;
  again: number;
  hard: number;
  good: number;
  easy: number;
}

export interface AppEvent {
  id: string;
  userId: string;
  kind: "source-ready" | "source-failed" | "generation-complete" | "system";
  title: string;
  body: string;
  href?: string;
  read: boolean;
  createdAt: string;
}

/* --------------------------- community newsfeed --------------------------- */

export interface FeedComment {
  id: string;
  userId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface FeedMedia {
  kind: "video" | "image" | "youtube";
  /** Upload file name under data/uploads (served via /api/media/). */
  src?: string;
  /** YouTube video id for link posts. */
  youtubeId?: string;
}

export interface FeedPost {
  id: string;
  userId: string;
  authorName: string;
  text: string;
  media?: FeedMedia;
  likes: string[];
  comments: FeedComment[];
  createdAt: string;
}

export interface UserPreferences {
  language: string;
  difficulty: Difficulty;
  dailyGoalMinutes: number;
  reminderTime: string;
  notifyReviews: boolean;
  notifyPlans: boolean;
  notifyProcessing: boolean;
  theme: "light" | "dark" | "system";
}

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  preferences: UserPreferences;
  createdAt: string;
}

/** Client-facing shape — the password hash never leaves the server. */
export type SafeUser = Omit<User, "passwordHash">;

export interface Session {
  token: string;
  userId: string;
  createdAt: string;
}

export interface Db {
  users: User[];
  sessions: Session[];
  sources: Source[];
  items: LibraryItem[];
  reviews: FlashcardReview[];
  studySessions: StudySession[];
  events: AppEvent[];
  posts: FeedPost[];
}
