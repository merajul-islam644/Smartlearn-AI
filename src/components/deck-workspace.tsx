"use client";

import { DeckDetail } from "./deck-detail";
import { NotesView } from "./notes-view";
import type { LibraryItem } from "@/lib/types";

/* Routes an item to the right workspace: decks get the deck detail /
 * draft-preview experience (spec §6.5, §6.6), notes get the reader. */

export function DeckWorkspace({ initialItem }: { initialItem: LibraryItem }) {
  if (initialItem.type === "notes") {
    return <NotesView initialItem={initialItem} />;
  }
  return <DeckDetail initialItem={initialItem} />;
}
