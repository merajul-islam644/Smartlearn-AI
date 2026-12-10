import { SourceWorkspace } from "@/components/source-workspace";

export const dynamic = "force-dynamic";

export default async function SourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SourceWorkspace sourceId={id} />;
}
