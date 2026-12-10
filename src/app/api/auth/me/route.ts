import { readDb, saveDb } from "@/lib/db";
import { badFields, json, readJson, withUser } from "@/lib/api-helpers";
import type { UserPreferences } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return withUser(async (user) => {
    return json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        preferences: user.preferences,
        createdAt: user.createdAt,
      },
    });
  });
}

interface PatchBody {
  name?: string;
  preferences?: Partial<UserPreferences>;
  currentPassword?: string;
  newPassword?: string;
}

export async function PATCH(req: Request) {
  return withUser(async (user) => {
    const body = await readJson<PatchBody>(req);
    const db = readDb();
    const row = db.users.find((u) => u.id === user.id)!;
    const bcrypt = (await import("bcryptjs")).default;

    if (typeof body?.name === "string") {
      if (body.name.trim().length < 2) return badFields("Please enter your name.");
      row.name = body.name.trim();
    }
    if (body?.preferences) {
      const p = body.preferences;
      row.preferences = {
        ...row.preferences,
        language: typeof p.language === "string" ? p.language : row.preferences.language,
        difficulty: p.difficulty ?? row.preferences.difficulty,
        dailyGoalMinutes:
          typeof p.dailyGoalMinutes === "number" && p.dailyGoalMinutes >= 5 && p.dailyGoalMinutes <= 480
            ? Math.round(p.dailyGoalMinutes)
            : row.preferences.dailyGoalMinutes,
        reminderTime:
          typeof p.reminderTime === "string" && /^\d{2}:\d{2}$/.test(p.reminderTime)
            ? p.reminderTime
            : row.preferences.reminderTime,
        notifyReviews: typeof p.notifyReviews === "boolean" ? p.notifyReviews : row.preferences.notifyReviews,
        notifyPlans: typeof p.notifyPlans === "boolean" ? p.notifyPlans : row.preferences.notifyPlans,
        notifyProcessing:
          typeof p.notifyProcessing === "boolean" ? p.notifyProcessing : row.preferences.notifyProcessing,
        theme: p.theme ?? row.preferences.theme,
      };
    }
    if (body?.newPassword) {
      if (body.newPassword.length < 8) {
        return badFields("New passwords need at least 8 characters.");
      }
      const ok = body.currentPassword
        ? await bcrypt.compare(body.currentPassword, row.passwordHash)
        : false;
      if (!ok) return badFields("Your current password is incorrect.", "Enter the password you sign in with.");
      row.passwordHash = await bcrypt.hash(body.newPassword, 10);
    }

    saveDb(db);
    return json({
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        preferences: row.preferences,
        createdAt: row.createdAt,
      },
    });
  });
}

export async function DELETE() {
  return withUser(async (user) => {
    const db = readDb();
    db.users = db.users.filter((u) => u.id !== user.id);
    db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    db.sources = db.sources.filter((s) => s.userId !== user.id);
    db.items = db.items.filter((i) => i.userId !== user.id);
    db.reviews = db.reviews.filter((r) => r.userId !== user.id);
    db.studySessions = db.studySessions.filter((s) => s.userId !== user.id);
    db.events = db.events.filter((e) => e.userId !== user.id);
    saveDb(db);
    return json({ ok: true });
  });
}
