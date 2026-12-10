import { notFound } from "next/navigation";
import { readDb, userItem } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { DeckWorkspace } from "@/components/deck-workspace";

export const dynamic = "force-dynamic";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = (await currentUser())!;
  const item = userItem(readDb(), user.id, id);
  if (!item) notFound();
  return <DeckWorkspace initialItem={item} />;
}
