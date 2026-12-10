"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  Archive,
  Bookmark,
  BookOpenText,
  Copy,
  FileText,
  MoreHorizontal,
  Pencil,
  Play,
  Search,
  Trash2,
} from "lucide-react";
import { api, RequestFailed } from "@/lib/client";
import { relativeDate } from "@/lib/shared";
import { Badge, Button, Field, TextInput, cn } from "./ui";
import { ConfirmDialog, Dialog, DropdownMenu, useToast } from "./overlays";
import { PageContainer, PageHeader } from "./shell";
import type { LibraryItem, Source } from "@/lib/types";

type Tab = "all" | "decks" | "notes" | "sources";

export function LibraryBrowser({
  initialItems,
  initialSources,
}: {
  initialItems: LibraryItem[];
  initialSources: Source[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const { push } = useToast();
  const [items, setItems] = useState(initialItems);
  const [sources, setSources] = useState(initialSources);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{ kind: "item" | "source"; id: string; title: string } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "item"; item: LibraryItem }
    | { kind: "source"; source: Source }
    | null
  >(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const q = params.get("q");
    if (q != null) setQuery(q);
  }, [params]);

  const savedItems = items.filter((i) => i.status === "saved");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (tab === "sources") {
      return sources.filter((s) => !q || s.title.toLowerCase().includes(q));
    }
    let list = savedItems;
    if (tab === "decks") list = list.filter((i) => i.type === "deck");
    if (tab === "notes") list = list.filter((i) => i.type === "notes");
    if (favoritesOnly) list = list.filter((i) => i.favorite);
    if (q) list = list.filter((i) => i.title.toLowerCase().includes(q) || (i.sourceTitle ?? "").toLowerCase().includes(q));
    return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [tab, savedItems, sources, query, favoritesOnly]);

  const counts = {
    all: savedItems.length,
    decks: savedItems.filter((i) => i.type === "deck").length,
    notes: savedItems.filter((i) => i.type === "notes").length,
    sources: sources.length,
  };

  /* -------------------------------- actions -------------------------------- */

  const renameOpen = (target: { kind: "item" | "source"; id: string; title: string }) => {
    setRenameTarget(target);
    setRenameValue(target.title);
  };

  const renameSave = async () => {
    if (!renameTarget || renameValue.trim().length === 0) return;
    setRenameBusy(true);
    try {
      if (renameTarget.kind === "item") {
        const res = await api.patch<{ item: LibraryItem }>(`/api/items/${renameTarget.id}`, { title: renameValue.trim() });
        setItems((cur) => cur.map((i) => (i.id === res.item.id ? res.item : i)));
      } else {
        const res = await api.patch<{ source: Source }>(`/api/sources/${renameTarget.id}`, { title: renameValue.trim() });
        setSources((cur) => cur.map((s) => (s.id === res.source.id ? res.source : s)));
      }
      push("success", "Renamed");
      setRenameTarget(null);
    } catch (err) {
      push("error", "Couldn’t rename", err instanceof RequestFailed ? err.message : undefined);
    } finally {
      setRenameBusy(false);
    }
  };

  const duplicate = async (item: LibraryItem) => {
    setBusyId(item.id);
    try {
      const res = await api.post<{ item: LibraryItem }>("/api/items", { itemId: item.id });
      setItems((cur) => [...cur, res.item]);
      push("success", "Duplicated", "The copy restarts study progress.");
    } catch (err) {
      push("error", "Couldn’t duplicate", err instanceof RequestFailed ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const toggleFavorite = async (item: LibraryItem) => {
    const prev = items;
    setItems((cur) => cur.map((i) => (i.id === item.id ? { ...i, favorite: !i.favorite } : i)));
    try {
      await api.patch(`/api/items/${item.id}`, { favorite: !item.favorite });
    } catch {
      setItems(prev);
      push("error", "Couldn’t update", "Check your connection and try again.");
    }
  };

  const archive = async (item: LibraryItem) => {
    const prev = items;
    setItems((cur) => cur.map((i) => (i.id === item.id ? { ...i, status: "archived" } : i)));
    try {
      await api.patch(`/api/items/${item.id}`, { status: "archived" });
      push("success", "Archived", "Find it later by clearing filters in search.");
    } catch {
      setItems(prev);
      push("error", "Couldn’t archive", "Check your connection and try again.");
    }
  };

  const doDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      if (deleteTarget.kind === "item") {
        await api.del(`/api/items/${deleteTarget.item.id}`);
        setItems((cur) => cur.filter((i) => i.id !== deleteTarget.item.id));
        push("success", "Deleted");
      } else {
        const res = await api.del<{ detachedItems: number }>(`/api/sources/${deleteTarget.source.id}`);
        setSources((cur) => cur.filter((s) => s.id !== deleteTarget.source.id));
        push(
          "success",
          "Source deleted",
          res.detachedItems > 0
            ? `${res.detachedItems} generated item${res.detachedItems === 1 ? "" : "s"} stay in your library, no longer linked to it.`
            : undefined,
        );
      }
      setDeleteTarget(null);
    } catch (err) {
      push("error", "Couldn’t delete", err instanceof RequestFailed ? err.message : undefined);
    } finally {
      setDeleteBusy(false);
    }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "all", label: "Study material" },
    { key: "decks", label: "Decks" },
    { key: "notes", label: "Notes" },
    { key: "sources", label: "Sources" },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="My Library"
        subtitle="Everything you’ve created — study material and the sources it came from."
        actions={
          <Link href="/create">
            <Button>
              <BookOpenText size={16} aria-hidden />
              Create
            </Button>
          </Link>
        }
      />

      {/* Tabs */}
      <div role="tablist" aria-label="Library content type" className="flex flex-wrap items-center gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-[8px] px-3 py-1.5 text-[13px] font-semibold transition-colors",
              tab === t.key ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            {t.label}
            <span className={cn("ml-1.5 rounded-full px-1.5 py-px text-[11px]", tab === t.key ? "bg-primary text-white" : "bg-surface-2 text-muted")}>
              {counts[t.key]}
            </span>
          </button>
        ))}
      </div>

      {/* Search + filters */}
      <div className="mt-4 mb-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-sm sm:flex-1">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <label htmlFor="library-search" className="sr-only">Search the library</label>
          <input
            id="library-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title…"
            className="h-10 w-full rounded-input border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-faint focus:border-primary"
          />
        </div>
        {tab !== "sources" && (
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            aria-pressed={favoritesOnly}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-input border px-3 text-[13px] font-semibold transition-colors",
              favoritesOnly ? "border-warning/50 bg-warning-soft text-warning" : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <Bookmark size={14} aria-hidden className={favoritesOnly ? "fill-current" : undefined} />
            Favorites
          </button>
        )}
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-surface px-6 py-14 text-center">
          <p className="text-[15px] font-semibold text-ink">
            {query ? "Nothing matches that search" : tab === "sources" ? "No sources yet" : "Nothing here yet"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
            {query
              ? "Try a shorter term."
              : tab === "sources"
                ? "Sources are the websites, PDFs, and texts your study material is generated from."
                : "Generate a deck or notes from a source and it will appear here."}
          </p>
          {!query && (
            <Link href="/create" className="mt-4 inline-block">
              <Button variant="secondary" size="sm">Add a source</Button>
            </Link>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {tab === "sources"
            ? (filtered as Source[]).map((s) => (
                <SourceRow
                  key={s.id}
                  source={s}
                  onRename={() => renameOpen({ kind: "source", id: s.id, title: s.title })}
                  onDelete={() => setDeleteTarget({ kind: "source", source: s })}
                />
              ))
            : (filtered as LibraryItem[]).map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  busy={busyId === item.id}
                  onOpen={() => router.push(item.type === "deck" ? `/flashcards/decks/${item.id}` : `/library/items/${item.id}`)}
                  onRename={() => renameOpen({ kind: "item", id: item.id, title: item.title })}
                  onDuplicate={() => void duplicate(item)}
                  onFavorite={() => void toggleFavorite(item)}
                  onArchive={() => void archive(item)}
                  onDelete={() => setDeleteTarget({ kind: "item", item })}
                />
              ))}
        </ul>
      )}

      {/* Rename dialog */}
      <Dialog
        open={renameTarget != null}
        onClose={() => setRenameTarget(null)}
        title={renameTarget?.kind === "source" ? "Rename source" : "Rename"}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenameTarget(null)}>Cancel</Button>
            <Button loading={renameBusy} onClick={renameSave}>Save</Button>
          </>
        }
      >
        <Field label="Title" htmlFor="rename-field" required>
          <TextInput
            id="rename-field"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && renameSave()}
          />
        </Field>
      </Dialog>

      {/* Delete confirmation with explicit consequences (spec §6.11) */}
      <ConfirmDialog
        open={deleteTarget != null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={doDelete}
        busy={deleteBusy}
        title={
          deleteTarget?.kind === "source"
            ? "Delete this source?"
            : deleteTarget && deleteTarget.kind === "item" && deleteTarget.item.type === "deck"
              ? "Delete this deck?"
              : "Delete these notes?"
        }
        message={
          deleteTarget?.kind === "source"
            ? `“${deleteTarget.source.title}” will be removed.`
            : deleteTarget && deleteTarget.kind === "item"
              ? `“${deleteTarget.item.title}” will be removed from your library.`
              : ""
        }
        consequence={
          deleteTarget?.kind === "source"
            ? "The original material can’t be reprocessed afterwards. Flashcards and notes already generated from it stay in your library, but they lose their link to this source and can’t be regenerated."
            : deleteTarget && deleteTarget.kind === "item" && deleteTarget.item.type === "deck"
              ? "Its cards and review history are deleted too. The original source stays in your library."
              : "The notes are deleted. The original source stays in your library."
        }
        confirmLabel="Delete"
      />
    </PageContainer>
  );
}

/* --------------------------------- rows --------------------------------- */

function ItemRow({
  item,
  busy,
  onOpen,
  onRename,
  onDuplicate,
  onFavorite,
  onArchive,
  onDelete,
}: {
  item: LibraryItem;
  busy: boolean;
  onOpen: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onFavorite: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const cards = item.cards ?? [];
  const due = cards.filter((c) => c.sched.reps > 0 && new Date(c.sched.dueAt).getTime() <= Date.now()).length;
  const started = cards.filter((c) => c.sched.reps > 0).length;
  const href = item.type === "deck" ? `/flashcards/decks/${item.id}` : `/library/items/${item.id}`;

  return (
    <li
      className={cn(
        "group flex items-center gap-4 rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:border-primary/40",
        busy && "opacity-60",
      )}
    >
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
          item.type === "deck" ? "bg-primary-soft text-primary" : "bg-accent-soft text-accent",
        )}
        aria-hidden
      >
        {item.type === "deck" ? <BookOpenText size={18} /> : <FileText size={18} />}
      </span>

      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <p className="flex items-center gap-2 truncate text-sm font-bold text-ink">
          {item.title}
          {item.favorite && <Bookmark size={13} className="shrink-0 fill-current text-warning" aria-label="Favorite" />}
        </p>
        <p className="mt-0.5 truncate text-[13px] text-muted">
          {item.type === "deck"
            ? `${cards.length} cards${item.sourceTitle ? ` · from ${item.sourceTitle}` : ""}`
            : `Notes${item.sourceTitle ? ` · from ${item.sourceTitle}` : ""}`}
          {" · updated " + relativeDate(item.updatedAt)}
        </p>
      </button>

      <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
        {item.type === "deck" && due > 0 && <Badge tone="warning">{due} due</Badge>}
        {item.type === "deck" && cards.length > 0 && (
          <Badge tone={started === cards.length ? "success" : "neutral"}>
            {started}/{cards.length} started
          </Badge>
        )}
      </div>

      {item.type === "deck" && (
        <Link href={`/flashcards/decks/${item.id}/study`} className="hidden shrink-0 sm:block">
          <Button size="sm" variant="secondary">
            <Play size={13} aria-hidden />
            Study
          </Button>
        </Link>
      )}

      <DropdownMenu
        trigger={({ toggle }) => (
          <Button variant="ghost" size="sm" onClick={toggle} aria-label={`Actions for ${item.title}`}>
            <MoreHorizontal size={17} aria-hidden />
          </Button>
        )}
        items={[
          { label: "Open", icon: <BookOpenText size={14} aria-hidden />, onSelect: onOpen },
          { label: "Rename", icon: <Pencil size={14} aria-hidden />, onSelect: onRename },
          { label: "Duplicate", icon: <Copy size={14} aria-hidden />, onSelect: onDuplicate },
          { label: item.favorite ? "Remove favorite" : "Favorite", icon: <Bookmark size={14} aria-hidden />, onSelect: onFavorite },
          { label: "Archive", icon: <Archive size={14} aria-hidden />, onSelect: onArchive },
          { label: "Delete", icon: <Trash2 size={14} aria-hidden />, onSelect: onDelete, danger: true },
        ]}
      />
    </li>
  );
}

function SourceRow({
  source,
  onRename,
  onDelete,
}: {
  source: Source;
  onRename: () => void;
  onDelete: () => void;
}) {
  const href = `/library/sources/${source.id}`;
  return (
    <li className="group flex items-center gap-4 rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:border-primary/40">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted" aria-hidden>
        <FileText size={18} />
      </span>
      <Link href={href} className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-ink">{source.title}</p>
        <p className="mt-0.5 truncate text-[13px] text-muted">
          {source.type === "website" ? "Website" : source.type === "pdf" ? "PDF" : source.type === "text" ? "Pasted text" : "Topic"}
          {source.wordCount > 0 ? ` · ${source.wordCount.toLocaleString()} words` : ""}
          {" · updated " + relativeDate(source.updatedAt)}
        </p>
      </Link>
      <Badge tone={source.processingStatus === "ready" ? "success" : source.processingStatus === "failed" ? "danger" : "warning"}>
        {source.processingStatus}
      </Badge>
      <DropdownMenu
        trigger={({ toggle }) => (
          <Button variant="ghost" size="sm" onClick={toggle} aria-label={`Actions for ${source.title}`}>
            <MoreHorizontal size={17} aria-hidden />
          </Button>
        )}
        items={[
          { label: "Open", icon: <BookOpenText size={14} aria-hidden />, onSelect: () => (window.location.href = href) },
          { label: "Rename", icon: <Pencil size={14} aria-hidden />, onSelect: onRename },
          { label: "Delete source", icon: <Trash2 size={14} aria-hidden />, onSelect: onDelete, danger: true },
        ]}
      />
    </li>
  );
}
