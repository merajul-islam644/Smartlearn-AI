"use client";

import { useEffect, useMemo, useState } from "react";
import { Clapperboard, ImagePlus, Link2, Loader2, UploadCloud, X } from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import type { FeedPostView } from "@/lib/feed-types";
import { PostCard } from "./post-card";
import { ReelsViewer } from "./reels-viewer";
import { Button, EmptyState, Spinner, TextArea, cn } from "./ui";
import { useToast } from "./overlays";
import { PageContainer, PageHeader } from "./shell";
import type { SafeUser } from "@/lib/types";

/* Community newsfeed: composer (text, video upload, or YouTube link),
 * the post list, and a Facebook-Reels-style full-screen viewer for posts
 * with video. Spec §1 — learners share what they learn. */

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export function Newsfeed({ viewer }: { viewer: SafeUser }) {
  const [posts, setPosts] = useState<FeedPostView[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reelsOpen, setReelsOpen] = useState(false);
  const { push } = useToast();

  const load = async () => {
    try {
      const res = await api.get<{ posts: FeedPostView[] }>("/api/feed");
      setPosts(res.posts);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof RequestFailed ? err.message : "The newsfeed could not be loaded.",
      );
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const videoPosts = useMemo(
    () => (posts ?? []).filter((p) => p.media?.kind === "video" || p.media?.kind === "youtube"),
    [posts],
  );

  const applyUpdate = (updated: FeedPostView) => {
    setPosts((cur) => (cur ? cur.map((p) => (p.id === updated.id ? updated : p)) : cur));
  };

  const applyDelete = (id: string) => {
    setPosts((cur) => (cur ? cur.filter((p) => p.id !== id) : cur));
  };

  return (
    <PageContainer className="max-w-2xl">
      <div className="flex items-start justify-between gap-4">
        <PageHeader
          title="Campus Feed"
          subtitle="Videos, reels, photos, and notes from fellow learners."
        />
        <Button
          variant="secondary"
          className="mt-6 shrink-0"
          onClick={() => setReelsOpen(true)}
          aria-haspopup="dialog"
        >
          <Clapperboard size={16} aria-hidden />
          Reels
        </Button>
      </div>

      {reelsOpen && (
        <ReelsViewer
          posts={videoPosts}
          onClose={() => setReelsOpen(false)}
          onPostUpdated={applyUpdate}
        />
      )}

      <div className="mb-6">
        <NewsfeedComposer
          onCreated={(post) => setPosts((cur) => (cur ? [post, ...cur] : [post]))}
          pushToast={push}
        />
      </div>

      {loadError ? (
        <div role="alert" className="rounded-card border border-line bg-surface p-8 text-center">
          <p className="font-semibold text-ink">{loadError}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : posts === null ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
          <Spinner />
          Loading the feed…
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          icon={<Clapperboard size={20} aria-hidden />}
          title="No posts yet"
          body="Be the first to share — a learning video, a YouTube link, or a short note about what you just learned."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              viewer={{ id: viewer.id, name: viewer.name }}
              onUpdated={applyUpdate}
              onDeleted={applyDelete}
            />
          ))}
        </div>
      )}
    </PageContainer>
  );
}

/* ------------------------------ composer ------------------------------ */

type ComposerMode = "text" | "photo" | "video" | "youtube";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function NewsfeedComposer({
  onCreated,
  pushToast,
}: {
  onCreated: (post: FeedPostView) => void;
  pushToast: ReturnType<typeof useToast>["push"];
}) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<ComposerMode>("text");
  const [file, setFile] = useState<File | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);

  // Object URL lifecycle for the photo preview.
  useEffect(() => {
    if (!photo) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const pickFile = (f: File) => {
    setError(null);
    if (f.size > MAX_VIDEO_BYTES) {
      setError({ message: "That video is over the 100 MB limit.", hint: "Trim or compress it, then attach again." });
      return;
    }
    if (!/\.(mp4|webm|mov|m4v)$/i.test(f.name) && !f.type.startsWith("video/")) {
      setError({ message: "Only video files (mp4, webm, mov) can be attached." });
      return;
    }
    setFile(f);
  };

  const pickPhoto = (f: File) => {
    setError(null);
    if (f.size > MAX_IMAGE_BYTES) {
      setError({ message: "That photo is over the 10 MB limit.", hint: "Export a smaller copy, then attach again." });
      return;
    }
    if (!/\.(jpg|jpeg|png|webp|gif)$/i.test(f.name) && !f.type.startsWith("image/")) {
      setError({ message: "Only photos (jpg, png, webp, gif) can be attached." });
      return;
    }
    setPhoto(f);
  };

  const canPost =
    !busy &&
    (text.trim().length > 0 ||
      (mode === "video" && file != null) ||
      (mode === "photo" && photo != null) ||
      (mode === "youtube" && youtubeUrl.trim().length > 0));

  const post = async () => {
    setError(null);
    if (!canPost) {
      setError({ message: "Write something first, or attach a photo or video." });
      return;
    }
    setBusy(true);
    try {
      let res: { post: FeedPostView };
      if (mode === "video" && file) {
        const form = new FormData();
        form.append("text", text.trim());
        form.append("file", file);
        res = await api.upload<{ post: FeedPostView }>("/api/feed", form);
      } else if (mode === "photo" && photo) {
        const form = new FormData();
        form.append("text", text.trim());
        form.append("file", photo);
        res = await api.upload<{ post: FeedPostView }>("/api/feed", form);
      } else if (mode === "youtube") {
        res = await api.post<{ post: FeedPostView }>("/api/feed", {
          text: text.trim(),
          youtubeUrl: youtubeUrl.trim(),
        });
      } else {
        res = await api.post<{ post: FeedPostView }>("/api/feed", { text: text.trim() });
      }
      onCreated(res.post);
      setText("");
      setFile(null);
      setPhoto(null);
      setYoutubeUrl("");
      setMode("text");
      pushToast("success", "Posted to Campus Feed");
    } catch (err) {
      setError({
        message:
          err instanceof RequestFailed
            ? err.message
            : "The post could not be published. Check your connection and try again.",
        hint: err instanceof RequestFailed ? err.apiError.hint : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const modes: { key: ComposerMode; label: string; icon: typeof Link2 }[] = [
    { key: "text", label: "Text", icon: Clapperboard },
    { key: "photo", label: "Photo", icon: ImagePlus },
    { key: "video", label: "Video", icon: UploadCloud },
    { key: "youtube", label: "YouTube", icon: Link2 },
  ];

  return (
    <div className="rounded-card border border-line bg-surface p-4 shadow-card">
      <TextArea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Share what you just learned…"
        aria-label="Write a post"
        maxLength={2000}
        className="min-h-20"
      />
      <div className="mt-1 flex items-center justify-between text-[11.5px] text-faint">
        <span>{text.length}/2000</span>
        {file && mode === "video" && <span>{(file.size / (1024 * 1024)).toFixed(1)} MB</span>}
      </div>

      {/* Mode tabs */}
      <div className="mt-2 flex items-center gap-1.5" role="tablist" aria-label="Post type">
        {modes.map((m) => (
          <button
            key={m.key}
            type="button"
            role="tab"
            aria-selected={mode === m.key}
            onClick={() => setMode(m.key)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12.5px] font-semibold transition-colors",
              mode === m.key
                ? "bg-primary-soft text-primary"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <m.icon size={14} aria-hidden />
            {m.label}
          </button>
        ))}
      </div>

      {/* Mode-specific input */}
      {mode === "photo" && (
        <div className="mt-3">
          {photo && photoPreview ? (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoPreview}
                alt="Attached photo preview"
                className="max-h-72 w-full rounded-[10px] border border-line object-contain"
              />
              <button
                type="button"
                onClick={() => setPhoto(null)}
                aria-label="Remove attached photo"
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
              >
                <X size={15} aria-hidden />
              </button>
              <p className="mt-1 text-[11.5px] text-faint">
                {photo.name} · {(photo.size / (1024 * 1024)).toFixed(2)} MB
              </p>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-card border-2 border-dashed border-line-strong px-4 py-6 text-center transition-colors hover:border-primary hover:bg-primary-soft/30">
              <ImagePlus size={20} className="text-primary" aria-hidden />
              <span className="text-[13px] font-semibold text-ink">Choose a photo</span>
              <span className="text-[12px] text-muted">jpg, png, webp, or gif — up to 10 MB</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) pickPhoto(f);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
      )}

      {mode === "video" && (
        <div className="mt-3">
          {file ? (
            <div className="flex items-center justify-between gap-3 rounded-[10px] border border-line bg-surface-2/60 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <Clapperboard size={16} className="shrink-0 text-primary" aria-hidden />
                <p className="truncate text-[13px] font-semibold text-ink">{file.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setFile(null)}
                aria-label="Remove attached video"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-faint hover:text-danger"
              >
                <X size={14} aria-hidden />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-card border-2 border-dashed border-line-strong px-4 py-6 text-center transition-colors hover:border-primary hover:bg-primary-soft/30">
              <UploadCloud size={20} className="text-primary" aria-hidden />
              <span className="text-[13px] font-semibold text-ink">Choose a video</span>
              <span className="text-[12px] text-muted">mp4, webm, or mov — up to 100 MB</span>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) pickFile(f);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
      )}

      {mode === "youtube" && (
        <div className="mt-3">
          <label htmlFor="youtube-url" className="sr-only">
            YouTube link
          </label>
          <input
            id="youtube-url"
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            inputMode="url"
            autoComplete="off"
            className="h-10 w-full rounded-input border border-line bg-surface px-3 text-sm text-ink placeholder:text-faint focus:border-primary"
          />
          <p className="mt-1 text-[11.5px] text-faint">Watch, Shorts, and youtu.be links all work.</p>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-3 rounded-[9px] border border-danger/40 bg-danger-soft px-3.5 py-2.5">
          <p className="text-[13px] font-semibold text-danger">{error.message}</p>
          {error.hint && <p className="mt-0.5 text-xs leading-snug text-danger/80">{error.hint}</p>}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-[12px] leading-snug text-faint">
          Posts are visible to everyone using this app.
        </p>
        <Button onClick={() => void post()} loading={busy} disabled={!canPost}>
          {busy ? (
            <>
              <Loader2 size={15} className="animate-spin" aria-hidden />
              Posting…
            </>
          ) : (
            "Post"
          )}
        </Button>
      </div>
    </div>
  );
}
