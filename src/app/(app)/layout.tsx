import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { AppShell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");

  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    preferences: user.preferences,
    createdAt: user.createdAt,
  };

  return <AppShell user={safeUser}>{children}</AppShell>;
}
