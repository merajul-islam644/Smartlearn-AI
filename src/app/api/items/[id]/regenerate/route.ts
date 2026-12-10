import { pushEvent, readDb, saveDb, userItem, userSource } from "@/lib/db";
import { apiError, json, readJson, withUser } from "@/lib/api-helpers";
import { generateMaterial } from "@/lib/generate";
import { isExtractError } from "@/lib/extract";
import type { GenerateConfig } from "@/lib/types";
import type { GenerateResult } from "@/lib/generate";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Params = { params: Promise<{ id: string }> };

/** Regenerate — either the whole item (spec §6.5: with confirmation in the UI)
 * or a single card (index passed in body), preserving unrelated edits. */
export async function POST(req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const item = userItem(db, user.id, id);
    if (!item) return apiError(404, "Item not found.", undefined, "not_found");

    const body = await readJson<{ cardId?: string }>(req);
    if (body?.cardId && item.cards) {
      // Single-card regeneration needs an AI provider to write genuinely new
      // content; the offline generator is deterministic and would return the
      // same sentence. Be honest about that instead of pretending.
      const { aiAvailable } = await import("@/lib/ai");
      if (!aiAvailable()) {
        return apiError(
          409,
          "Regenerating a single card needs an AI provider.",
          "This deployment uses the offline generator, which always produces the same card from the same text. Delete the card and add your own instead.",
          "ai_not_configured",
        );
      }
      const source = item.sourceId ? userSource(db, user.id, item.sourceId) : undefined;
      if (!source) {
        return apiError(409, "The original source was deleted.", "Regeneration needs the source content.", "source_missing");
      }
      const card = item.cards.find((c) => c.id === body.cardId);
      if (!card) return apiError(404, "Card not found.", undefined, "not_found");
      const included = (source.sections ?? []).filter((s) =>
        (source.includedSectionIds ?? source.sections?.map((x) => x.id) ?? []).includes(s.id),
      );
      const result: GenerateResult = await generateMaterial(
        included.length > 0 ? included : source.sections ?? [],
        item.config ?? { output: "deck", difficulty: item.difficulty, amount: "balanced" },
      );
      const fresh = result.cards?.find(
        (c) => c.front !== card.front && c.back !== card.back,
      ) ?? result.cards?.[0];
      if (!fresh) {
        return apiError(502, "The AI didn’t return a replacement card.", "Try again.", "ai_output_invalid");
      }
      // Preserve this card's study progress; only its content changes.
      card.front = fresh.front;
      card.back = fresh.back;
      card.sourceReference = fresh.sourceReference ?? card.sourceReference;
      item.generator = result.generator;
      item.updatedAt = new Date().toISOString();
      saveDb(db);
      return json({ item, regeneratedCardId: card.id });
    }

    // Full regeneration
    const source = item.sourceId ? userSource(db, user.id, item.sourceId) : undefined;
    if (!source || source.processingStatus !== "ready") {
      return apiError(
        409,
        "The original source is missing or was deleted.",
        "Regeneration works from source content. Duplicate the deck and edit cards manually instead.",
        "source_missing",
      );
    }
    const config: GenerateConfig =
      item.config ?? { output: item.type, difficulty: item.difficulty, amount: "balanced" };
    const included = (source.sections ?? []).filter((s) =>
      (source.includedSectionIds ?? []).includes(s.id),
    );
    let result;
    try {
      result = await generateMaterial(included.length > 0 ? included : source.sections ?? [], config);
    } catch (err) {
      if (isExtractError(err)) return apiError(502, err.message, err.hint, err.code);
      throw err;
    }

    item.cards = result.cards;
    item.notes = result.notes;
    item.generator = result.generator;
    item.updatedAt = new Date().toISOString();
    if (item.status === "draft") {
      pushEvent(db, {
        userId: user.id,
        kind: "generation-complete",
        title: "Regenerated",
        body: `“${item.title}” was regenerated.`,
        href: `/library/items/${item.id}`,
      });
    }
    saveDb(db);
    return json({ item });
  });
}
