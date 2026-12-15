import type { FeedComment, FeedPost } from "./types";

/** A feed post as returned by GET /api/feed — with the viewer-specific
 * like state computed server-side. */
export interface FeedPostView extends FeedPost {
  likedByMe: boolean;
  likeCount: number;
}

export type { FeedComment };
