import { newId, pushEvent, readDb, saveDb, userSource } from "@/lib/db";
import { apiError, badFields, json, readJson, withUser } from "@/lib/api-helpers";
import { generateMaterial } from "@/lib/generate";
import { isExtractError } from "@/lib/extract";
import type { GenerateConfig, LibraryItem } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Params = { params: Promise<{ id: string }> };

/** Generate a draft item from selected sections (spec §6.4–6.5). The draft is
 * fully editable before “Save to library” makes it permanent. */
export async function POST(req: Request, { params }: Params) {
  return withUser(async (user) => {
    const { id } = await params;
    const db = readDb();
    const source = userSource(db, user.id, id);
    if (!source) return apiError(404, "Source not found.", undefined, "not_found");
    if (source.processingStatus !== "ready") {
      return apiError(409, "This source hasn’t finished processing yet.", undefined, "not_ready");
    }

    const body = await readJson<GenerateConfig>(req);
    if (!body || (body.output !== "deck" && body.output !== "notes")) {
      return badFields("Choose what to generate.");
    }
    const included = (source.sections ?? []).filter((s) =>
      (source.includedSectionIds ?? []).includes(s.id),
    );
    if (included.length === 0) {
      return badFields("Select at least one section of the source first.");
    }

    const config: GenerateConfig = {
      output: body.output,
      difficulty: body.difficulty ?? "match",
      amount: body.amount ?? "balanced",
      cardCount: typeof body.cardCount === "number" ? body.cardCount : undefined,
      style: body.style,
      explanation: body.explanation,
      language: body.language,
    };

    let result;
    try {
      result = await generateMaterial(included, config);
    } catch (err) {
      if (isExtractError(err)) {
        return apiError(502, err.message, err.hint, err.code);
      }
      throw err;
    }

    const now = new Date().toISOString();
    const item: LibraryItem = {
      id: newId(),
      userId: user.id,
      sourceId: source.id,
      sourceTitle: source.title,
      type: config.output,
      title:
        config.output === "deck"
          ? `${source.title} — flashcards`
          : `${source.title} — notes`,
      status: "draft",
      favorite: false,
      difficulty: config.difficulty,
      config,
      cards: result.cards,
      notes: result.notes,
      generator: result.generator,
      createdAt: now,
      updatedAt: now,
    };
    db.items.push(item);
    pushEvent(db, {
      userId: user.id,
      kind: "generation-complete",
      title: config.output === "deck" ? "Flashcards ready to review" : "Notes ready to review",
      body: `“${item.title}” was generated and is waiting for your review.`,
      href: `/library/items/${item.id}`,
    });
    saveDb(db);

    return json({ item, notice: result.notice }, 201);
  });
}
