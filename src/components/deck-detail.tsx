"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Bookmark,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { relativeDate } from "@/lib/shared";
import { Badge, Button, Field, TextInput, cn } from "./ui";
import { ConfirmDialog, Dialog, useToast } from "./overlays";
import { Breadcrumbs, PageContainer } from "./shell";
import { CardEditorDialog } from "./card-editor";
import { NotesView } from "./notes-view";
import type { Flashcard, LibraryItem } from "@/lib/types";

/* Deck detail + editable draft preview (spec §6.5, §6.6). */

export function DeckDetail({ initialItem }: { initialItem: LibraryItem }) {
  const [item, setItem] = useState(initialItem);
  const { push } = useToast();
  const router = useRouter();

  if (item.type === "notes") {
    return <NotesView initialItem={item} />;
  }

  const cards = item.cards ?? [];
  const isDraft = item.status === "draft";
  const counts = {
    total: cards.length,
    new: cards.filter((c) => c.status === "new").length,
    learning: cards.filter((c) => c.status === "learning").length,
    due: cards.filter((c) => c.sched.reps > 0 && new Date(c.sched.dueAt).getTime() <= Date.now()).length,
    mastered: cards.filter((c) => c.status === "mastered").length,
  };

  /* ------------------------------- actions ------------------------------- */

  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(item.title);
  const [renameBusy, setRenameBusy] = useState(false);

  const rename = async () => {
    setRenameBusy(true);
    try {
      const res = await api.patch<{ item: LibraryItem }>(`/api/items/${item.id}`, { title: name.trim() });
      setItem(res.item);
      setRenaming(false);
      push("success", "Renamed");
    } catch (err) {
      push("error", "Couldn’t rename", err instanceof RequestFailed ? err.message : undefined);
    } finally {
      setRenameBusy(false);
    }
  };

  const toggleFavorite = async () => {
    const prev = item;
    setItem({ ...item, favorite: !item.favorite });
    try {
      await api.patch(`/api/items/${item.id}`, { favorite: !item.favorite });
    } catch {
      setItem(prev); // rollback (spec §8.8: optimistic only with rollback)
      push("error", "Couldn’t update", "Check your connection and try again.");
    }
  };

  const [saveBusy, setSaveBusy] = useState(false);
  const saveDraft = async () => {
    setSaveBusy(true);
    try {
      const res = await api.patch<{ item: LibraryItem }>(`/api/items/${item.id}`, { status: "saved" });
      setItem(res.item);
      push("success", "Saved to library", "You can study it any time.");
    } catch {
      push("error", "Couldn’t save", "Check your connection and try again.");
    } finally {
      setSaveBusy(false);
    }
  };

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const doDelete = async () => {
    setDeleting(true);
    try {
      await api.del(`/api/items/${item.id}`);
      push("success", isDraft ? "Draft discarded" : "Deck deleted");
      router.push(isDraft ? `/library/sources/${item.sourceId ?? ""}` : "/library");
    } catch (err) {
      push("error", "Couldn’t delete", err instanceof RequestFailed ? err.message : undefined);
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  /* ------------------------------ regeneration ----------------------------- */

  const [confirmRegen, setConfirmRegen] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);

  const regenerateAll = async () => {
    setRegenBusy(true);
    try {
      const res = await api.post<{ item: LibraryItem }>(`/api/items/${item.id}/regenerate`);
      setItem(res.item);
      push("success", "Regenerated", "New cards replaced the old set.");
    } catch (err) {
      push("error", "Regeneration failed", err instanceof RequestFailed ? err.message : undefined);
    } finally {
      setRegenBusy(false);
      setConfirmRegen(false);
    }
  };

  const regenerateOne = async (card: Flashcard) => {
    try {
      const res = await api.post<{ item: LibraryItem }>(`/api/items/${item.id}/regenerate`, { cardId: card.id });
      setItem(res.item);
      push("success", "Card regenerated");
    } catch (err) {
      push(
        "error",
        "Couldn’t regenerate this card",
        err instanceof RequestFailed ? err.message : undefined,
      );
    }
  };

  /* ------------------------------ card editing ----------------------------- */

  const [editor, setEditor] = useState<{ mode: "add" | "edit"; card?: Flashcard } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Flashcard | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const submitEditor = async (front: string, back: string): Promise<Flashcard | null> => {
    try {
      if (editor?.mode === "edit" && editor.card) {
        const res = await api.patch<{ card: Flashcard }>(
          `/api/items/${item.id}/cards/${editor.card.id}`,
          { front, back },
        );
        setItem((cur) => ({ ...cur, cards: cur.cards!.map((c) => (c.id === res.card.id ? res.card : c)) }));
        push("success", "Card updated");
        return res.card;
      }
      const res = await api.post<{ card: Flashcard }>(`/api/items/${item.id}/cards`, { front, back });
      setItem((cur) => ({ ...cur, cards: [...cur.cards!, res.card] }));
      push("success", "Card added");
      return res.card;
    } catch (err) {
      throw err instanceof RequestFailed ? err : new Error("Couldn’t save the card.");
    }
  };

  const doDeleteCard = async () => {
    if (!pendingDelete) return;
    setDeleteBusy(true);
    try {
      await api.del(`/api/items/${item.id}/cards/${pendingDelete.id}`);
      setItem((cur) => ({ ...cur, cards: cur.cards!.filter((c) => c.id !== pendingDelete!.id) }));
      push("success", "Card deleted");
      setPendingDelete(null);
    } catch (err) {
      push("error", "Couldn’t delete", err instanceof RequestFailed ? err.message : undefined);
      setDeleteBusy(false);
    }
  };

  /* ------------------------------- filtering ------------------------------- */

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("order");

  const visible = useMemo(() => {
    let list = [...cards];
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((c) => c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q));
    }
    if (statusFilter !== "all") list = list.filter((c) => c.status === statusFilter);
    if (sort === "az") list.sort((a, b) => a.front.localeCompare(b.front));
    if (sort === "status") {
      const order: Flashcard["status"][] = ["new", "learning", "review", "mastered"];
      list.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    }
    return list;
  }, [cards, query, statusFilter, sort]);

  /* --------------------------------- render --------------------------------- */

  return (
    <PageContainer>
      <Breadcrumbs trail={[
        { label: "My Library", href: "/library" },
        isDraft ? { label: "Draft review" } : { label: "Flashcards", href: "/flashcards" },
        { label: item.title },
      ]} />

      {isDraft && (
        <div className="mb-5 flex flex-wrap items-start gap-3 rounded-card border border-warning/30 bg-warning-soft px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-warning">Draft — review before saving</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-warning/90">
              This deck isn’t in your library yet. Edit, delete, or regenerate cards, then save it when you’re happy.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button onClick={saveDraft} loading={saveBusy} size="sm">Save to library</Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>Discard</Button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary">{counts.total} cards</Badge>
            {counts.due > 0 && <Badge tone="warning">{counts.due} due</Badge>}
            {item.sourceTitle && !isDraft && <Badge tone="neutral">From: {item.sourceTitle}</Badge>}
            {item.generator === "extractive" && (
              <Badge tone="neutral">Offline generator</Badge>
            )}
          </div>
          <h1 className="mt-2 text-[28px] font-bold leading-tight tracking-tight text-ink">{item.title}</h1>
          <p className="mt-1.5 text-sm text-muted">
            {counts.new} new · {counts.learning} learning · {counts.due} due · {counts.mastered} mastered
            {item.lastStudiedAt ? ` · last studied ${relativeDate(item.lastStudiedAt)}` : " · not studied yet"}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="ghost" onClick={toggleFavorite} aria-pressed={item.favorite}>
            <Bookmark size={15} aria-hidden className={item.favorite ? "fill-current" : undefined} />
            {item.favorite ? "Favorited" : "Favorite"}
          </Button>
          <Button variant="secondary" onClick={() => setRenaming(true)}>
            <Pencil size={15} aria-hidden />
            Edit deck
          </Button>
          <Link href={`/flashcards/decks/${item.id}/study`} className={cards.length === 0 ? "pointer-events-none opacity-50" : ""}>
            <Button size="lg" disabled={cards.length === 0}>
              <Play size={16} aria-hidden />
              Study
            </Button>
          </Link>
        </div>
      </div>

      {/* Deck overview strip (spec §6.6) */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <OverviewStat label="Total cards" value={counts.total} />
        <OverviewStat label="New" value={counts.new} />
        <OverviewStat label="Learning" value={counts.learning} />
        <OverviewStat label="Due for review" value={counts.due} tone={counts.due > 0 ? "warning" : "neutral"} />
        <OverviewStat label="Mastered" value={counts.mastered} tone="success" />
      </div>

      {/* Controls */}
      <div className="mb-4 flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="relative lg:max-w-sm lg:flex-1">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <label htmlFor="deck-search" className="sr-only">Search cards</label>
          <input
            id="deck-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search front or back"
            className="h-10 w-full rounded-input border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-faint focus:border-primary"
          />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="deck-status" className="text-[13px] font-semibold text-muted">Status</label>
          <select
            id="deck-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-input border border-line bg-surface px-3 text-sm text-ink focus:border-primary"
          >
            <option value="all">All</option>
            <option value="new">New</option>
            <option value="learning">Learning</option>
            <option value="review">Review</option>
            <option value="mastered">Mastered</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="deck-sort" className="text-[13px] font-semibold text-muted">Sort</label>
          <select
            id="deck-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="h-10 rounded-input border border-line bg-surface px-3 text-sm text-ink focus:border-primary"
          >
            <option value="order">Deck order</option>
            <option value="az">A → Z</option>
            <option value="status">Status</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <Button variant="secondary" size="sm" onClick={() => setEditor({ mode: "add" })}>
            <Plus size={15} aria-hidden />
            Add card
          </Button>
          <Button variant="secondary" size="sm" loading={regenBusy} onClick={() => setConfirmRegen(true)} disabled={!item.sourceId}>
            <RotateCcw size={14} aria-hidden />
            Regenerate all
          </Button>
        </div>
      </div>

      {/* Card list */}
      {visible.length === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-surface px-6 py-14 text-center">
          <p className="text-[15px] font-semibold text-ink">
            {query || statusFilter !== "all" ? "No cards match" : "No cards yet"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
            {query || statusFilter !== "all"
              ? "Try a shorter term or clear the filters."
              : "Add cards manually, or regenerate the deck from its source."}
          </p>
        </div>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {visible.map((card) => (
            <CardRow
              key={card.id}
              card={card}
              onEdit={() => setEditor({ mode: "edit", card })}
              onDelete={() => setPendingDelete(card)}
              onRegenerate={() => void regenerateOne(card)}
            />
          ))}
        </ol>
      )}

      {/* Dialogs */}
      {editor && (
        <CardEditorDialog
          key={editor.mode + (editor.card?.id ?? "new")}
          open
          mode={editor.mode}
          initialFront={editor.card?.front ?? ""}
          initialBack={editor.card?.back ?? ""}
          onClose={() => setEditor(null)}
          onSubmit={submitEditor}
        />
      )}

      <ConfirmDialog
        open={pendingDelete != null}
        onClose={() => setPendingDelete(null)}
        onConfirm={doDeleteCard}
        title="Delete this card?"
        message={`“${(pendingDelete?.front ?? "").slice(0, 80)}” will be removed from the deck.`}
        consequence="Its review history resets permanently."
        confirmLabel="Delete card"
        busy={deleteBusy}
      />

      <ConfirmDialog
        open={confirmRegen}
        onClose={() => setConfirmRegen(false)}
        onConfirm={regenerateAll}
        title="Regenerate the whole deck?"
        message="SmartLearn will create a new set of cards from the source’s selected sections."
        consequence="All current cards and their study progress will be replaced — your manual edits won’t survive regeneration."
        confirmLabel="Regenerate all"
        busy={regenBusy}
      />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
        title={isDraft ? "Discard this draft?" : "Delete this deck?"}
        message={isDraft
          ? "The draft isn’t in your library yet — discarding removes it."
          : "The deck, its cards, and this deck’s review history will be removed."}
        consequence={isDraft ? undefined : "This can’t be undone."}
        confirmLabel={isDraft ? "Discard draft" : "Delete deck"}
        busy={deleting}
      />

      <Dialog
        open={renaming}
        onClose={() => setRenaming(false)}
        title="Rename deck"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenaming(false)}>Cancel</Button>
            <Button loading={renameBusy} onClick={rename}>Save</Button>
          </>
        }
      >
        <Field label="Deck title" htmlFor="deck-title" required>
          <TextInput id="deck-title" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
      </Dialog>
    </PageContainer>
  );
}

function CardRow({
  card,
  onEdit,
  onDelete,
  onRegenerate,
}: {
  card: Flashcard;
  onEdit: () => void;
  onDelete: () => void;
  onRegenerate: () => void;
}) {
  return (
    <li className="group rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:border-primary/40">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold leading-snug text-ink">{card.front}</p>
          <p className="mt-1 text-[13px] leading-snug text-muted">{card.back}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge tone={statusTone(card.status)}>{statusLabel(card.status)}</Badge>
            {card.sourceReference && (
              <span className="text-xs text-faint">Ref: {card.sourceReference}</span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 max-lg:opacity-100">
          <Button variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit card: ${card.front.slice(0, 40)}`}>
            <Pencil size={14} aria-hidden />
          </Button>
          <Button variant="ghost" size="sm" onClick={onRegenerate} aria-label={`Regenerate card: ${card.front.slice(0, 40)}`}>
            <RotateCcw size={14} aria-hidden />
          </Button>
          <Button variant="ghost" size="sm" onClick={onDelete} aria-label={`Delete card: ${card.front.slice(0, 40)}`}>
            <Trash2 size={14} aria-hidden />
          </Button>
        </div>
      </div>
    </li>
  );
}

function OverviewStat({ label, value, tone = "neutral" }: { label: string; value: number; tone?: "neutral" | "warning" | "success" }) {
  return (
    <div
      className={cn(
        "rounded-card border bg-surface p-4 shadow-card",
        tone === "warning" && "border-warning/40",
        tone === "success" && "border-success/30",
        tone === "neutral" && "border-line",
      )}
    >
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <p className="mt-1 text-[22px] font-bold leading-7 text-ink">{value}</p>
    </div>
  );
}

function statusTone(s: Flashcard["status"]) {
  return s === "mastered" ? "success" : s === "review" ? "primary" : s === "learning" ? "warning" : "neutral";
}

function statusLabel(s: Flashcard["status"]) {
  return s === "new" ? "New" : s === "learning" ? "Learning" : s === "review" ? "Review" : "Mastered";
}
