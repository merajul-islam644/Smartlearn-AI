"use client";

import { useEffect, useRef, useState } from "react";
import { Heart, Volume2, VolumeX, X } from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { relativeDate } from "@/lib/shared";
import type { FeedPostView } from "@/lib/feed-types";
import { IconButton, cn } from "./ui";
import { useToast } from "./overlays";

/* Full-screen vertical reels viewer (Facebook-Reels style): snap-scrolling
 * slides, tap to pause, mute toggle, and like — for every post that has
 * video media (uploaded or YouTube). */

export function ReelsViewer({
  posts,
  onClose,
  onPostUpdated,
}: {
  posts: FeedPostView[];
  onClose: () => void;
  onPostUpdated: (post: FeedPostView) => void;
}) {
  const [muted, setMuted] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  // Lock body scroll and close on Escape.
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const reels = posts.filter(
    (p) => p.media?.kind === "video" || p.media?.kind === "youtube",
  );

  return (
    <div className="fixed inset-0 z-[70] bg-black" role="dialog" aria-label="Reels viewer">
      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 py-3">
        <p className="text-sm font-bold text-white">Reels</p>
        <div className="flex items-center gap-1.5">
          <IconButton
            label={muted ? "Unmute videos" : "Mute videos"}
            onClick={() => setMuted((m) => !m)}
            className="text-white hover:bg-white/10"
          >
            {muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
          </IconButton>
          <IconButton label="Close reels" onClick={onClose} className="text-white hover:bg-white/10">
            <X size={20} aria-hidden />
          </IconButton>
        </div>
      </div>

      {reels.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-[15px] font-semibold text-white">No reels yet</p>
          <p className="max-w-sm text-sm leading-relaxed text-white/70">
            Post a video or a YouTube link in the newsfeed and it will play here in full screen.
          </p>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="quiet-scroll h-full snap-y snap-mandatory overflow-y-auto overscroll-contain"
        >
          {reels.map((post) => (
            <ReelSlide
              key={post.id}
              post={post}
              muted={muted}
              onPostUpdated={onPostUpdated}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ReelSlide({
  post,
  muted,
  onPostUpdated,
}: {
  post: FeedPostView;
  muted: boolean;
  onPostUpdated: (post: FeedPostView) => void;
}) {
  const { push } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [liked, setLiked] = useState(post.likedByMe);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.muted = muted;
  }, [muted]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  };

  const toggleLike = async () => {
    const prevLiked = liked;
    const prevCount = likeCount;
    setLiked(!prevLiked);
    setLikeCount(prevCount + (prevLiked ? -1 : 1));
    try {
      const res = await api.post<{ liked: boolean; likeCount: number }>(`/api/feed/${post.id}/like`);
      setLiked(res.liked);
      setLikeCount(res.likeCount);
      onPostUpdated({ ...post, likedByMe: res.liked, likeCount: res.likeCount });
    } catch (err) {
      setLiked(prevLiked);
      setLikeCount(prevCount);
      push("error", "Couldn’t update the like", err instanceof RequestFailed ? err.message : undefined);
    }
  };

  return (
    <div className="relative flex h-full w-full snap-start items-center justify-center">
      <div className="relative h-full w-full max-w-[440px]">
        {post.media?.kind === "video" && post.media.src ? (
          <>
            <video
              ref={videoRef}
              src={`/api/media/${post.media.src}`}
              className="h-full w-full object-contain"
              loop
              muted
              autoPlay
              playsInline
              onClick={togglePlay}
              aria-label={`Reel by ${post.authorName}`}
            />
            {paused && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
                <span className="rounded-full bg-black/50 px-4 py-2 text-sm font-semibold text-white">Paused</span>
              </span>
            )}
          </>
        ) : post.media?.kind === "youtube" && post.media.youtubeId ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${post.media.youtubeId}?autoplay=1`}
            title={`Reel by ${post.authorName}`}
            allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="h-full w-full"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : null}

        {/* Overlay info + like */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/70 to-transparent p-4 pb-6">
          <div className="pointer-events-auto min-w-0 flex-1 text-white">
            <p className="text-[13px] font-bold">{post.authorName}</p>
            <p className="text-[11px] text-white/70">{relativeDate(post.createdAt)}</p>
            {post.text && (
              <p className="mt-1.5 line-clamp-3 text-[13px] leading-snug text-white/90">{post.text}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void toggleLike()}
            aria-pressed={liked}
            aria-label={liked ? "Unlike this reel" : "Like this reel"}
            className="pointer-events-auto flex flex-col items-center gap-1 pb-1"
          >
            <Heart
              size={28}
              aria-hidden
              className={cn("transition-transform active:scale-125", liked ? "fill-current text-danger" : "text-white")}
            />
            <span className="text-[12px] font-bold text-white">{likeCount}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
