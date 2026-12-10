"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, FileText, Pencil, Info } from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { relativeDate } from "@/lib/shared";
import { Badge, Button, cn } from "./ui";
import { ConfirmDialog, useToast } from "./overlays";
import { Breadcrumbs, PageContainer } from "./shell";
import type { LibraryItem } from "@/lib/types";

/* Summary-and-notes item view (spec §6.4 output: Summary and notes). */

export function NotesView({ initialItem }: { initialItem: LibraryItem }) {
  const [item, setItem] = useState(initialItem);
  const { push } = useToast();
  const router = useRouter();
  const isDraft = item.status === "draft";
  const notes = item.notes;

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.patch<{ item: LibraryItem }>(`/api/items/${item.id}`, { status: "saved" });
      setItem(res.item);
      push("success", "Saved to library");
    } catch {
      push("error", "Couldn’t save", "Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const doDelete = async () => {
    setDeleting(true);
    try {
      await api.del(`/api/items/${item.id}`);
      push("success", isDraft ? "Draft discarded" : "Notes deleted");
      router.push("/library");
    } catch {
      push("error", "Couldn’t delete", "Check your connection and try again.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const toggleFavorite = async () => {
    const prev = item;
    setItem({ ...item, favorite: !item.favorite });
    try {
      await api.patch(`/api/items/${item.id}`, { favorite: !item.favorite });
    } catch {
      setItem(prev);
      push("error", "Couldn’t update", "Check your connection and try again.");
    }
  };

  if (!notes) {
    return (
      <PageContainer width="narrow">
        <div role="alert" className="rounded-card border border-line bg-surface p-8 text-center">
          <p className="font-semibold text-ink">This notes document is empty.</p>
          <p className="mt-1 text-sm text-muted">Regenerate it from its source, or delete it from the library.</p>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <Breadcrumbs trail={[
        { label: "My Library", href: "/library" },
        isDraft ? { label: "Draft review" } : { label: "Notes" },
        { label: item.title },
      ]} />

      {isDraft && (
        <div className="mb-5 flex items-start gap-3 rounded-card border border-warning/30 bg-warning-soft px-5 py-4">
          <Info size={17} className="mt-0.5 shrink-0 text-warning" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-warning">Draft — review before saving</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-warning/90">
              This notes document isn’t in your library yet. Review it, then save it when you’re happy.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button onClick={save} loading={saving} size="sm">Save to library</Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>Discard</Button>
          </div>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone="accent"><FileText size={12} aria-hidden /> Notes</Badge>
        {item.sourceTitle && !isDraft && <Badge tone="neutral">From: {item.sourceTitle}</Badge>}
        {item.generator === "extractive" && <Badge tone="neutral">Offline generator</Badge>}
        <button
          type="button"
          onClick={toggleFavorite}
          aria-pressed={item.favorite}
          className={cn(
            "ml-auto inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-semibold transition-colors",
            item.favorite ? "bg-warning-soft text-warning" : "text-muted hover:bg-surface-2",
          )}
        >
          <Bookmark size={14} aria-hidden className={item.favorite ? "fill-current" : undefined} />
          {item.favorite ? "Favorited" : "Favorite"}
        </button>
      </div>

      <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">{item.title}</h1>
      <p className="mt-1.5 text-sm text-muted">Generated {relativeDate(item.createdAt)}</p>

      <section className="mt-6 rounded-card border border-line bg-surface p-6 shadow-card" aria-labelledby="notes-summary">
        <h2 id="notes-summary" className="text-[15px] font-bold text-ink">Summary</h2>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5">
          {notes.summary.map((b, i) => (
            <li key={i} className="text-[14px] leading-relaxed text-ink">{b}</li>
          ))}
        </ul>
      </section>

      <section className="mt-4 flex flex-col gap-4">
        {notes.sections.map((sec, i) => (
          <div key={i} className="rounded-card border border-line bg-surface p-6 shadow-card">
            <h2 className="text-[15px] font-bold text-ink">{sec.title}</h2>
            <ul className="mt-3 flex list-disc flex-col gap-2 pl-5">
              {sec.bullets.map((b, j) => (
                <li key={j} className="text-[14px] leading-relaxed text-ink">{b}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
        title={isDraft ? "Discard this draft?" : "Delete these notes?"}
        message={isDraft
          ? "The draft isn’t in your library yet — discarding removes it."
          : "These notes will be removed from your library."}
        consequence={isDraft ? undefined : "This can’t be undone."}
        confirmLabel={isDraft ? "Discard" : "Delete notes"}
        busy={deleting}
      />
    </PageContainer>
  );
}
