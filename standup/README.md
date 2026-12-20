# Standup — async daily check-ins (by HVT)

An add-on for Atlas: a 60-second written check-in (yesterday / today / blockers), blockers-first digest, blocker board, history and search.

## Run
```
npm install
npm run dev -- --port 3105     # http://localhost:3105 → "Try the demo"
npm test                       # Vitest: scheduler idempotency, skip rules, local-time windows, carry-over
npm run typecheck && npm run build
npm run scheduler              # one scheduler tick against the running server (POST /api/cron/tick)
npm run seed:reset             # delete .data/db.json; re-seeded on next request
```
With no Supabase env vars the app uses a local JSON store at `.data/db.json`, seeded with a fictional company (Kaveri Labs). Prompts, digests and unblocker notices go to **Outbox** (`/app/outbox`) instead of email. A **demo clock** (Outbox page) lets you simulate 09:35 / 11:05 IST at any hour.

## Env vars
| Var | Purpose |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Switch to the Supabase adapter (server only). |
| `SESSION_SECRET` | Signs session/edit cookies. Required with Supabase. |
| `CRON_SECRET` | Bearer token for `/api/cron/tick`. Required with Supabase. |
| `APP_URL` | Base URL used in answer links. |
| `STANDUP_DATA_FILE` | Local store path (default `.data/db.json`). |

## Atlas API contract (`Authorization: Bearer su_live_…`, keys stored as SHA-256, shown once in Settings → API keys)
- `GET /api/v1/me`
- `PUT /api/v1/people/:external_ref` `{ email, name, state_code?, timezone?, active? }`
- `PUT /api/v1/teams/:external_ref` `{ name, lead_ref?, member_refs[] }`
- `PUT /api/v1/absences` `{ person_ref, days[], source?: 'atlas_leave', remove? }`
- `PUT /api/v1/people/:ref/tasks` `{ tasks: [{ ref, title, project_ref?, project_name? }] }`
- `GET /api/v1/today?person=ref` → pending (fresh single-use answer_url) / submitted / skipped
- `GET /api/v1/summary?team=ref&day=YYYY-MM-DD`
- `GET /api/v1/blockers?status=open|acknowledged|resolved|unresolved|all&project_ref=&team=`
- Webhooks: `checkin.submitted`, `blocker.opened`, `blocker.resolved`, `summary.ready`, signed `Standup-Signature: t=…,v1=HMAC_SHA256(secret, t + "." + body)`.

## Demo clock
The demo always opens on a working day. On a weekend it starts on the last Friday at 09:20 IST (simulated). The clock chip in the top bar shows simulated time; change it on **Outbox**: 09:35 / 10:05 / 11:05 / 11:35, **Next working day** (to see yesterday's prefill and "Still blocked?" carry-over), or real time. The simulated clock keeps ticking in real time once set. Keyboard: `Ctrl/⌘ K` palette, `G` then `T/B/S/H/O/A/,` to navigate, `C` to check in, `Ctrl/⌘ ⏎` to send a check-in.

## Database
`supabase/migrations/0001_init.sql`: every table in spec §6 with RLS. Policies key off `people.auth_user_id = auth.uid()`; the server adapter uses the service role (bypasses RLS). The SQL has not been run against a live Postgres in this repo.

## Not done / known gaps
- Supabase adapter (`src/lib/store/supabase.ts`) is partial and untested: loads whole tables and diffs on write; no scheduler lock; no Supabase Auth (demo sign-in is disabled in Supabase mode).
- No real email sending (outbox table only). Phase 3 items (reply-by-email, Slack, AI summary, weekly digest, export) not built.
- Holiday dates are a library marked "verify" (national + KA, MH, TN) — check against state gazettes.
