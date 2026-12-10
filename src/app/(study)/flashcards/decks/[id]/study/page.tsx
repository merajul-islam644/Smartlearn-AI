import { notFound } from "next/navigation";
import { readDb, userItem } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { StudySession } from "@/components/study-session";

export const dynamic = "force-dynamic";

export default async function StudyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = (await currentUser())!;
  const item = userItem(readDb(), user.id, id);
  if (!item || item.type !== "deck" || (item.cards?.length ?? 0) === 0) notFound();

  return <StudySession deck={item} />;
}
