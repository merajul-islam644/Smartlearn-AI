import { currentUser } from "@/lib/session";
import { Newsfeed } from "@/components/newsfeed";

export const dynamic = "force-dynamic";
export const metadata = { title: "Campus Feed" };

export default async function NewsfeedPage() {
  const user = (await currentUser())!;
  return (
    <Newsfeed
      viewer={{
        id: user.id,
        name: user.name,
        email: user.email,
        preferences: user.preferences,
        createdAt: user.createdAt,
      }}
    />
  );
}
