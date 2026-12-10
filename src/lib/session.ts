import { cookies } from "next/headers";
import { findUser, newId, readDb, saveDb } from "./db";
import type { User } from "./types";

export const SESSION_COOKIE = "sl_session";
const THIRTY_DAYS = 60 * 60 * 24 * 30;

export async function createSession(userId: string): Promise<string> {
  const db = readDb();
  const token = newId() + newId();
  db.sessions.push({ token, userId, createdAt: new Date().toISOString() });
  saveDb(db);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: THIRTY_DAYS,
    path: "/",
  });
  return token;
}

export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = readDb();
  const session = db.sessions.find((s) => s.token === token);
  if (!session) return null;
  return findUser(db, session.userId) ?? null;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = readDb();
    db.sessions = db.sessions.filter((s) => s.token !== token);
    saveDb(db);
  }
  jar.delete(SESSION_COOKIE);
}

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Not signed in");
  }
}
