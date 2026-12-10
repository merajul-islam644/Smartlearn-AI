import bcrypt from "bcryptjs";
import { findUserByEmail, readDb } from "@/lib/db";
import { apiError, badFields, json, readJson } from "@/lib/api-helpers";
import { createSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await readJson<{ email?: string; password?: string }>(req);
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  if (!email || !password) {
    return badFields("Enter your email and password.");
  }

  const db = readDb();
  const user = findUserByEmail(db, email);
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !ok) {
    return apiError(
      401,
      "Email or password is incorrect.",
      "Check your details and try again.",
      "bad_credentials",
    );
  }

  await createSession(user.id);
  return json({ user: { id: user.id, name: user.name, email: user.email, preferences: user.preferences } });
}
