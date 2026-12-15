"use client";

import { useRef, useState } from "react";
import {
  Heart,
  MessageCircle,
  MoreVertical,
  SendHorizonal,
  Trash2,
} from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { relativeDate } from "@/lib/shared";
import type { FeedComment, FeedPostView } from "@/lib/feed-types";
import { ConfirmDialog, DropdownMenu, useToast } from "./overlays";
import { Button, IconButton, TextInput, cn } from "./ui";

/* One newsfeed post: author, text, media (upload or YouTube), like +
 * inline comments, and author-only delete. Likes are optimistic with
 * rollback (spec §8.8). */

interface Viewer {
  id: string;
  name: string;
}

export function PostCard({
  post,
  viewer,
  onUpdated,
  onDeleted,
}: {
  post: FeedPostView;
  viewer: Viewer;
  onUpdated: (post: FeedPostView) => void;
  onDeleted: (id: string) => void;
}) {
  const { push } = useToast();
  const [liked, setLiked] = useState(post.likedByMe);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<FeedComment[]>(post.comments);
  const [commentText, setCommentText] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const lastTapRef = useRef(0);

  const isMine = post.userId === viewer.id;

  const toggleLike = async () => {
    const prevLiked = liked;
    const prevCount = likeCount;
    setLiked(!prevLiked);
    setLikeCount(prevCount + (prevLiked ? -1 : 1));
    try {
      const res = await api.post<{ liked: boolean; likeCount: number }>(`/api/feed/${post.id}/like`);
      setLiked(res.liked);
      setLikeCount(res.likeCount);
      onUpdated({ ...post, likedByMe: res.liked, likeCount: res.likeCount, likes: res.liked ? [...post.likes, viewer.id] : post.likes.filter((u) => u !== viewer.id) });
    } catch {
      setLiked(prevLiked);
      setLikeCount(prevCount);
      push("error", "Couldn’t update the like", "Check your connection and try again.");
    }
  };

  const addComment = async () => {
    const text = commentText.trim();
    if (text.length === 0 || commentBusy) return;
    setCommentBusy(true);
    try {
      const res = await api.post<{ comment: FeedComment }>(`/api/feed/${post.id}/comments`, { text });
      setComments((cur) => [...cur, res.comment]);
      setCommentText("");
      onUpdated({ ...post, comments: [...post.comments, res.comment] });
    } catch (err) {
      push("error", "Couldn’t post the comment", err instanceof RequestFailed ? err.message : undefined);
    } finally {
      setCommentBusy(false);
    }
  };

  const deleteComment = async (commentId: string) => {
    const prev = comments;
    setComments((cur) => cur.filter((c) => c.id !== commentId));
    try {
      await api.del(`/api/feed/${post.id}/comments/${commentId}`);
    } catch {
      setComments(prev);
      push("error", "Couldn’t delete the comment", "Check your connection and try again.");
    }
  };

  const doDeletePost = async () => {
    setDeleting(true);
    try {
      await api.del(`/api/feed/${post.id}`);
      onDeleted(post.id);
      push("success", "Post deleted");
    } catch (err) {
      push("error", "Couldn’t delete the post", err instanceof RequestFailed ? err.message : undefined);
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <article className="rounded-card border border-line bg-surface shadow-card">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-4">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-white"
          aria-hidden
        >
          {post.authorName
            .split(/\s+/)
            .map((p) => p[0])
            .filter(Boolean)
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink">{post.authorName}</p>
          <p className="text-xs text-muted">{relativeDate(post.createdAt)}</p>
        </div>
        {isMine && (
          <DropdownMenu
            align="end"
            trigger={({ toggle }) => (
              <IconButton label="Post menu" onClick={toggle}>
                <MoreVertical size={17} aria-hidden />
              </IconButton>
            )}
            items={[
              {
                label: "Delete post",
                icon: <Trash2 size={14} aria-hidden />,
                onSelect: () => setConfirmDelete(true),
                danger: true,
              },
            ]}
          />
        )}
      </div>

      {/* Text */}
      {post.text && (
        <p className="whitespace-pre-wrap px-4 pt-3 text-[14px] leading-relaxed text-ink">{post.text}</p>
      )}

      {/* Media */}
      {post.media?.kind === "video" && post.media.src && (
        <div className="mt-3 bg-black">
          <video
            controls
            preload="metadata"
            src={`/api/media/${post.media.src}`}
            className="max-h-[480px] w-full"
            aria-label={`Video posted by ${post.authorName}`}
          />
        </div>
      )}
      {post.media?.kind === "image" && post.media.src && (
        <div className="mt-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/media/${post.media.src}`}
            alt={`Photo posted by ${post.authorName}`}
            loading="lazy"
            className="max-h-[560px] w-full object-contain bg-black"
          />
        </div>
      )}
      {post.media?.kind === "youtube" && post.media.youtubeId && (
        <div className="mt-3 aspect-video w-full">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${post.media.youtubeId}`}
            title={`Video posted by ${post.authorName}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-1 px-2 py-1.5">
        <button
          type="button"
          onClick={() => void toggleLike()}
          onDoubleClick={() => {
            const now = Date.now();
            if (now - lastTapRef.current < 350 && !liked) void toggleLike();
            lastTapRef.current = now;
          }}
          aria-pressed={liked}
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-semibold transition-colors",
            liked ? "text-danger" : "text-muted hover:bg-surface-2 hover:text-ink",
          )}
        >
          <Heart size={17} aria-hidden className={liked ? "fill-current" : undefined} />
          {likeCount > 0 ? likeCount : "Like"}
        </button>
        <button
          type="button"
          onClick={() => setCommentsOpen((o) => !o)}
          aria-expanded={commentsOpen}
          className="flex h-9 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <MessageCircle size={17} aria-hidden />
          {comments.length > 0 ? comments.length : "Comment"}
        </button>
      </div>

      {/* Comments */}
      {commentsOpen && (
        <div className="border-t border-line px-4 py-3">
          <ul className="flex flex-col gap-2.5">
            {comments.map((c) => (
              <li key={c.id} className="flex items-start gap-2.5">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-bold text-muted"
                  aria-hidden
                >
                  {c.authorName
                    .split(/\s+/)
                    .map((p) => p[0])
                    .filter(Boolean)
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </span>
                <div className="min-w-0 flex-1 rounded-[10px] bg-surface-2/70 px-3 py-2">
                  <p className="text-[12.5px] font-bold text-ink">
                    {c.authorName}
                    <span className="ml-2 font-normal text-faint">{relativeDate(c.createdAt)}</span>
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-snug text-ink">{c.text}</p>
                </div>
                {c.userId === viewer.id && (
                  <IconButton label="Delete comment" onClick={() => void deleteComment(c.id)} className="h-7 w-7">
                    <Trash2 size={13} aria-hidden />
                  </IconButton>
                )}
              </li>
            ))}
            {comments.length === 0 && (
              <li className="py-1 text-[13px] text-muted">No comments yet — start the discussion.</li>
            )}
          </ul>

          <div className="mt-3 flex items-center gap-2">
            <label htmlFor={`comment-${post.id}`} className="sr-only">
              Write a comment
            </label>
            <TextInput
              id={`comment-${post.id}`}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void addComment();
                }
              }}
              placeholder="Write a comment…"
              maxLength={500}
              className="h-9"
            />
            <IconButton
              label="Post comment"
              variant="primary"
              onClick={() => void addComment()}
              disabled={commentText.trim().length === 0 || commentBusy}
            >
              <SendHorizonal size={15} aria-hidden />
            </IconButton>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDeletePost}
        busy={deleting}
        title="Delete this post?"
        message="The post and its comments will be removed from the newsfeed."
        consequence={
          post.media?.kind === "video"
            ? "The uploaded video file is deleted too. This can’t be undone."
            : post.media?.kind === "image"
              ? "The uploaded photo file is deleted too. This can’t be undone."
              : "This can’t be undone."
        }
        confirmLabel="Delete post"
      />
    </article>
  );
}

export function AuthorInitials({ name }: { name: string }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-white" aria-hidden>
      {name
        .split(/\s+/)
        .map((p) => p[0])
        .filter(Boolean)
        .slice(0, 2)
        .join("")
        .toUpperCase()}
    </span>
  );
}
