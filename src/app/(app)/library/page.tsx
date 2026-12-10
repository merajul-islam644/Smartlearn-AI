import { readDb } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { LibraryBrowser } from "@/components/library-browser";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Library" };

export default async function LibraryPage() {
  const user = (await currentUser())!;
  const db = readDb();
  const items = db.items.filter((i) => i.userId === user.id);
  const sources = db.sources
    .filter((s) => s.userId === user.id)
    .map(({ sections: _sections, ...rest }) => rest);

  return <LibraryBrowser initialItems={items} initialSources={sources} />;
}
