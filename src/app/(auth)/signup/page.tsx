import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { SignupForm } from "@/components/auth-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create account" };

export default async function SignupPage() {
  if (await currentUser()) redirect("/dashboard");
  return <SignupForm />;
}
