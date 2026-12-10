import { NextResponse } from "next/server";
import { currentUser } from "./session";
import type { User } from "./types";

/* Shared helpers for route handlers: auth guard, JSON responses, and a
   consistent error shape so the UI can always render actionable messages. */

export function json(data: unknown, init?: number | ResponseInit): NextResponse {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

export function apiError(
  status: number,
  message: string,
  hint?: string,
  code = "bad_request",
): NextResponse {
  return NextResponse.json({ error: { code, message, hint } }, { status });
}

export async function withUser(
  fn: (user: User) => Promise<Response>,
): Promise<Response> {
  const user = await currentUser();
  if (!user) return apiError(401, "You need to sign in.", undefined, "unauthorized");
  try {
    return await fn(user);
  } catch (err) {
    console.error("[api]", err);
    return apiError(
      500,
      "The request could not be completed.",
      err instanceof Error ? err.message : undefined,
      "server_error",
    );
  }
}

export async function readJson<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export function badFields(message: string, hint?: string): NextResponse {
  return apiError(422, message, hint, "invalid_fields");
}
