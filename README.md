# SmartLearn AI

**Bring your learning material. Get a complete study system.**

SmartLearn AI turns learning sources — websites, PDFs, pasted notes — into flashcards,
structured notes, and spaced-repetition review sessions. This is the MVP implementation of
`SmartLearn_AI_Design_Specification.md` (§14 MVP scope).

## Run it

```bash
npm install
npm run build
npm run start        # → http://localhost:3000
```

For development: `npm run dev` (use `DATA_DIR=./data-dev npm run dev` to isolate dev data
from the production store).

## The core workflow

**Add a source → Understand the content → Generate study material → Review and edit →
Study → Track retention → Review again.**

1. **Create** — pick Website URL, PDF upload, Pasted text, or Topic (topic needs an AI
   provider; the others never do).
2. **Processing** — real server-side extraction with persistent status (queued →
   extracting → structuring → ready). Survives navigation and refresh; cancels; retries
   with actionable errors.
3. **Source review** — inspect the extracted outline, include/exclude sections, preview
   text, rename, then configure generation (output, difficulty, amount, card count).
4. **Draft preview** — every generated deck/notes lands as an editable draft: edit,
   delete, regenerate (all or single), add cards manually — and only “Save to library”
   makes it permanent.
5. **Study mode** — full-screen, keyboard-first (Space reveal, 1–4 rate, Esc exit),
   ratings only after reveal, Again/Hard/Good/Easy scheduling on an SM-2-derived
   algorithm, “review difficult cards” re-queue, honest self-rated summary.
6. **Progress** — activity, recall mix, mastery breakdown, and next-7-days review
   workload, all computed from what you actually did.
7. **AI assistant** — floating launcher at the bottom right (hidden in study mode).
   With `AI_*` env vars set it's a real LLM tutor grounded in your library; without
   them it's a labeled offline assistant that answers from your real data. The panel
   has a kebab menu with New chat, Chat history, and Configuration views (history and
   config are stored only in your browser).
8. **Campus Feed** — a community feed in the sidebar: post text, photo uploads
   (up to 10 MB), video uploads (up to 100 MB, streamed with HTTP Range support so
   seeking works), or YouTube links (watch/Shorts/youtu.be). Like, comment, and
   delete your own posts; a Reels button opens a full-screen vertical viewer for
   every post with video.

## Stack and how it maps to the spec (§13)

| Spec recommends | MVP uses | Why / swap path |
| --- | --- | --- |
| Next.js + TypeScript + Tailwind | ✅ same (App Router, Tailwind v4) | — |
| shadcn/ui + Radix | Hand-rolled accessible primitives (`src/components/ui.tsx`, `overlays.tsx`) | Full control of the design system; swap-in ready |
| PostgreSQL + Prisma/Drizzle | JSON file store (`src/lib/db.ts`) with identical entity shapes | Zero-setup demo; replace `db.ts` only |
| Auth.js | Session-cookie auth with bcrypt hashing (`src/lib/session.ts`) | Same ownership model; swap for Auth.js later |
| Redis + BullMQ | In-process async pipeline with persistent status | Status lives in the store, so jobs are re-attachable; move `pipeline.ts` to BullMQ when scaling |
| Readability extraction | Cheerio-based readability-style extractor (`src/lib/extract.ts`) | Real fetch + section detection, works on Wikipedia/docs |
| LLM generation | Provider-agnostic adapter + deterministic offline generator | Two gateway styles supported via `.env.local` (gitignored, server-only): **Anthropic-compatible** — `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_MODEL` (e.g. a LiteLLM gateway serving GLM models) — or **OpenAI-compatible** — `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`. Without either, the offline extractive generator runs (labeled in the UI) — every card’s answer is a sentence from your source, nothing invented |

## Honesty rules implemented (spec §8, §11)

- No fake OAuth buttons; no fake percentages; no fabricated activity or metrics.
- Quiz / Learning Plans nav pages are real routes with honest “arrives in v1.1 / v1.2”
  states.
- Video source is shown disabled with an explanation, not implied to work.
- Forgot-password confirms receipt but states no email service is configured.
- Failed processing shows the error code, message, and an actionable hint, plus Retry.
- Study ratings are labeled “self-rated — not an objectively measured score”.
- Deleting a source explains that generated items stay but lose regeneration.

## Data

Everything lives under `data/` (gitignored): `db.json` + `uploads/`. Ownership is
enforced on every resource; password hashes never leave the server; **Settings → Export
your data** downloads everything that belongs to the signed-in user as JSON.

## Verified end-to-end

Signup → paste-text source (real extraction + title detection) → outline review →
flashcard generation (offline generator) → draft edit → save → full-screen study with
real ratings → partial-session exit with save → persistence across reloads → progress
charts from real data → notes generation → real Wikipedia extraction (10 sections,
3.9k words) → mobile layouts (390px, no horizontal overflow) → dark mode. Console clean
(no hydration or runtime errors).
