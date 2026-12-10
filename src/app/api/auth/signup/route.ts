import bcrypt from "bcryptjs";
import { findUserByEmail, newId, readDb, saveDb } from "@/lib/db";
import { apiError, badFields, json, readJson } from "@/lib/api-helpers";
import { createSession } from "@/lib/session";
import type { UserPreferences } from "@/lib/types";

export const dynamic = "force-dynamic";

interface Body {
  name?: string;
  email?: string;
  password?: string;
}

function defaultPreferences(): UserPreferences {
  return {
    language: "auto",
    difficulty: "match",
    dailyGoalMinutes: 20,
    reminderTime: "18:00",
    notifyReviews: true,
    notifyPlans: true,
    notifyProcessing: true,
    theme: "system",
  };
}

export async function POST(req: Request) {
  const body = await readJson<Body>(req);
  const name = body?.name?.trim() ?? "";
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";

  if (name.length < 2) return badFields("Please enter your name.", "At least 2 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return badFields("That email address doesn’t look right.", "Check for typos and try again.");
  }
  if (password.length < 8) {
    return badFields("Passwords need at least 8 characters.", "Use a mix of letters, numbers, or symbols.");
  }

  const db = readDb();
  if (findUserByEmail(db, email)) {
    return apiError(
      409,
      "An account with this email already exists.",
      "Sign in instead, or use a different email.",
      "email_taken",
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    id: newId(),
    name,
    email,
    passwordHash,
    preferences: defaultPreferences(),
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  saveDb(db);
  await createSession(user.id);

  return json({ user: { id: user.id, name: user.name, email: user.email, preferences: user.preferences } }, 201);
}
