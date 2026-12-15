import { readDb, userItem, userSource } from "@/lib/db";
import { apiError, badFields, withUser } from "@/lib/api-helpers";
import { llmStreamTarget } from "@/lib/ai";
import { buildChatSystem } from "@/lib/chat-context";
import type { LibraryItem, User } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* Real-time chat: streams the tutor's reply token-by-token over SSE so the
 * panel types live, like a real chat. Emits `data: {"text":"…"}chunks,
 * `data: {"error":"…"}` on failure, then `data: [DONE]`. */

const hits = new Map<string, number[]>();
function rateLimited(userId: string): boolean {
  const now = Date.now();
  const list = (hits.get(userId) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(userId, list);
  return list.length > 20;
}

export async function POST(req: Request) {
  return withUser(async (user) => {
    const body = (await req.json().catch(() => null)) as
      | { message?: string; itemId?: string; itemKind?: "deck" | "notes" | "source" }
      | null;
    const message = body?.message?.trim() ?? "";
    if (message.length === 0) return badFields("Type a question first.");
    if (message.length > 2000) return badFields("Keep questions under 2000 characters.");
    if (rateLimited(user.id)) {
      return apiError(429, "You’re sending messages very quickly.", "Wait a few seconds and try again.", "rate_limited");
    }

    let deck: LibraryItem | undefined;
    let viewingTitle: string | undefined;
    if (body?.itemId) {
      if (body.itemKind === "source") {
        const source = userSource(readDb(), user.id, body.itemId);
        if (source) viewingTitle = source.title;
      } else {
        const item = userItem(readDb(), user.id, body.itemId);
        if (item) {
          deck = item.type === "deck" ? item : undefined;
          viewingTitle = item.title;
        }
      }
    }

    const target = llmStreamTarget();
    if (!target) {
      return apiError(409, "No AI provider is configured on this server.", undefined, "ai_not_configured");
    }

    const system = buildChatSystem(user, deck, viewingTitle);
    const upstreamBody =
      target.style === "anthropic"
        ? {
            ...target.body,
            system,
            messages: [{ role: "user", content: message }],
          }
        : {
            ...target.body,
            messages: [
              { role: "system", content: system },
              { role: "user", content: message },
            ],
          };

    let upstream: Response;
    try {
      upstream = await fetch(target.url, {
        method: "POST",
        signal: AbortSignal.timeout(60_000),
        headers: target.headers,
        body: JSON.stringify(upstreamBody),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return apiError(502, `The AI gateway is unreachable. ${msg}`, undefined, "ai_provider_error");
    }
    if (!upstream.ok || !upstream.body) {
      const text = await upstream.text().catch(() => "");
      return apiError(502, `The AI provider returned HTTP ${upstream.status}. ${text.slice(0, 160)}`, undefined, "ai_provider_error");
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (payload: Record<string, unknown>) =>
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        const done = () => controller.enqueue(encoder.encode("data: [DONE]\n\n"));

        try {
          const reader = upstream.body!.getReader();
          let buffer = "";
          let produced = false;

          outer: while (true) {
            const { done: doneReading, value } = await reader.read();
            if (doneReading) break;
            buffer += decoder.decode(value, { stream: true });

            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload || payload === "[DONE]") continue;

              try {
                const evt = JSON.parse(payload) as {
                  type?: string;
                  delta?: { text?: string };
                  choices?: { delta?: { content?: string } }[];
                  error?: { message?: string } | string;
                };
                if (evt.error) {
                  const msg = typeof evt.error === "string" ? evt.error : evt.error.message;
                  send({ error: msg ?? "Provider stream error." });
                  break outer;
                }
                // Anthropic style
                if (evt.type === "content_block_delta" && evt.delta?.text) {
                  send({ text: evt.delta.text });
                  produced = true;
                }
                // OpenAI style
                const openaiText = evt.choices?.[0]?.delta?.content;
                if (openaiText) {
                  send({ text: openaiText });
                  produced = true;
                }
              } catch {
                // partial JSON line — ignore, next chunk completes it
              }
            }
          }

          if (!produced) {
            send({ error: "The AI provider returned no content. Try again." });
          }
          done();
          controller.close();
        } catch (err) {
          try {
            send({ error: err instanceof Error ? err.message : "Stream failed." });
            done();
            controller.close();
          } catch {
            controller.close();
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  });
}
