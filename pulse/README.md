# Pulse by HVT

Anonymous pulse surveys, eNPS, onboarding check-ins and exit surveys for Indian teams. It's a standalone app that plugs into **Atlas** as a premium add-on, alongside Leadwise and Recap.

Spec: [`../pulse-surveys-enps.md`](../pulse-surveys-enps.md). This build covers Phase 1, the Phase 2 API and lifecycle triggers, and most of Phase 3 (actions, "You said, we did", the manager view and Hindi).

---

## Run it

```bash
npm install
npm run dev -- --port 3103     # or: the "pulse-dev" launch config
```

Open http://localhost:3103 and choose **Open the demo** to pick a role. You don't need credentials. With no Supabase env vars set, Pulse runs on a **local demo store** in `.data/db.json`, seeded on first request with a fictional 40-person company:

- **Neemtree Labs** (a made-up company, not a customer) has 4 departments: Engineering 15, Sales 11, Operations 9 and Finance & People 5.
- It has 6 closed monthly pulses and the current month's pulse, which is open and about half answered. The eNPS rises to about +24.
- **Finance & People never reaches 5 responses**, so it is always greyed out.
- It also has rolling onboarding check-ins (day 7/30/90), an exit survey with 3 leavers (under the threshold, so hidden), and 3 actions, 2 of them published as "You said, we did".

| Command | What it does |
|---|---|
| `npm run dev` | Next.js dev server (accepts `--port`) |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest: anonymity, eNPS maths, API |
| `npm run seed:reset` | Delete `.data/db.json`; it is re-seeded on the next request (also: Settings → Reset demo data) |

### Demo roles (one click, no password)

| Role | Person | Sees |
|---|---|---|
| HR admin | Ananya Rao | Dashboard, results, surveys, library, people, actions, outbox, settings and API keys |
| Leadership | Vikram Mehta (CEO) | Dashboard, results, actions, feed. No survey editing |
| Manager | Rohan Iyer | Only his team (7 reports), only when 5 or more have answered |
| Employee | Sneha Kulkarni | Her open survey (in-app card) and "You said, we did" |

### Try the anonymity flow

1. Sign in as HR. The **Dashboard** shows eNPS, the trend, the response rate and the heatmap. Finance & People is greyed out ("Not enough responses"). Operations is greyed out too ("Hidden to protect a smaller group"); see the subtraction rule below.
2. Open **Outbox** (local only). It lists the emails that would have gone out. Open any link, ideally on a phone-sized window, and answer. Then refresh the dashboard: the response rate goes up. The link won't work a second time.
3. On **Results**, combine filters, for example Engineering + Pune + a tenure band. Small or subtractable groups return nothing.

---

## Environment variables

See `.env.example`. With none of them set, Pulse runs in local demo mode.

| Var | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | When both are set, the data layer uses Supabase (server-side, service role) instead of `.data/db.json` |
| `PULSE_SECRET` | Signs demo sessions and HMACs manager ids on responses. **Set a long random value in production** |
| `PULSE_BASE_URL` | Origin used in `answer_url`s returned to Atlas (defaults to the request origin) |
| `CRON_SECRET` | Bearer token for `GET /api/cron/daily` |
| `PULSE_DATA_FILE` | Path of the local store (default `.data/db.json`) |

---

## Atlas API contract (v1)

Auth: `Authorization: Bearer pu_live_…`. Create keys in **Settings → API keys**. A key is shown once; only its SHA-256 is stored. Revoked keys get `401`. Errors look like `{ "error": { "code", "message" } }`.

```
GET  /api/v1/me
  → { product: "pulse", org: { id, name }, threshold, languages, api_version }

PUT  /api/v1/people/:external_ref
  ← { email, name, department, location, manager_ref, joined_on, active }   // Atlas profile id as external_ref
  → 201 { person, created: true } | 200 { person, created: false }

POST /api/v1/triggers/onboarding
  ← { external_ref, joined_on }
  → { external_ref, joined_on, checkins: [{ survey_id, day: 7|30|90, send_on, status: scheduled|sent|skipped_past }] }

POST /api/v1/triggers/exit
  ← { external_ref, last_working_date }
  → { external_ref, survey_id, status: "sent"|"answered", anonymous }     // status only, never answers

GET  /api/v1/summary?period=YYYY-MM          (default: latest pulse month)
  → { period, threshold, shown, responses, enps, enps_trend: [{ period, enps }],
      response_rate, themes: [{ theme, label, score, delta }],
      departments: [{ name, score, enps, n } | { name, score: null, enps: null, n: null, hidden: "small"|"subtraction" }],
      biggest_mover: { theme, label, group, delta, score } | null }

GET  /api/v1/open-surveys?person=:external_ref
  → [{ survey_id, title, kind, closes_at, anonymous, answer_url }]       // for the Atlas "My Work" card
```

`answer_url` is a fresh single-use link for the in-app card. It doesn't invalidate the emailed link: whichever is used first wins, and both stop working after that.

Example (after creating a key in Settings):

```bash
curl -s -H "Authorization: Bearer pu_live_…" "http://localhost:3103/api/v1/summary?period=2026-12"
```

How Atlas wires it up (spec §8): add `'pulse'` to `org_extensions` / `EXTENSIONS`, push the roster with `PUT /people` nightly and on change, call `/triggers/onboarding` when `lifecycle_status` becomes `onboarding`, call `/triggers/exit` on a new `hr_offboarding` row, and read `/summary` for the CEO "Team mood" tile and Insights. Atlas never stores individual answers.

`GET /api/cron/daily` (Bearer `CRON_SECRET`) opens scheduled surveys, sends reminders on days 2 and 4 to people who haven't answered, sends due onboarding check-ins, closes surveys (and schedules the next run of a recurring one), and deletes answers past the retention period (default 3 years).

---

## Anonymity design

Anonymity is the product, so it's enforced in the data model and on the server, not just hidden in the UI.

**Who and what are kept apart.**
- `participation` records **who** was asked and **whether** they answered. It drives the response rate and reminders. Raw tokens are never stored, only SHA-256 hashes.
- `responses` and `answers` record **what** was said, with only coarse attributes: department, location, tenure band (`<6m`, `6-12m`, `1-3y`, `3y+`) and `manager_key`, an HMAC of the manager's id. They have **no person id, user id, email, token or participation id**.
- `submitted_on` (and `participation.responded_on`) is a **date**, rounded to the day in IST.
- New responses are inserted at a random position in the local store, and the seed is shuffled, so storage order can't be matched against participation order.

**Thresholds (src/lib/anonymity.ts, applied only in src/lib/results.ts):**
1. **Minimum group size.** Any group under the threshold (default 5, never below 3) returns nothing: no score, no count and no comments.
2. **Combined filters.** Each filter combination is checked on its own. A group is also hidden if dropping any one filter leaves a parent group that differs from it by 1 to threshold−1 responses, because subtracting would reveal those people.
3. **Partitions (heatmap rows, the department list in the API).** If the hidden groups add up to fewer than the threshold, the next-smallest group is hidden too. Otherwise "company total minus the shown departments" would reveal the small one. The same rule applies to single-group views, so a department the heatmap hides can't be opened on its own. Settings → "Protect small groups from subtraction" turns this off. It's on by default, and that is why Operations is greyed out in the demo.

4. **Several surveys in one scope** (two fortnightly pulses in a month, a pulse plus an eNPS survey). One person can answer each survey, so counting responses would let 3 people who answered twice pass a threshold of 5. Every survey that contributes to a group must pass rules 1–3 on its own, and per-question, per-theme and eNPS counts use the largest per-survey count as the number of people.
5. **No live differencing.** While a survey is open, answers submitted today (IST) are added to results tomorrow. Otherwise someone could compare the dashboard before and after one person answers. The response rate still updates live.

**Where data is read.** Only `src/lib/results.ts` reads raw `responses` and `answers`; a test scans `src/` to enforce this. Retention in `surveys.ts` deletes by date and never returns rows. The browser never queries raw responses. In Supabase, RLS is enabled on every table and no policy exists for `responses`, `answers`, `participation`, `api_keys` or `outbox`, and grants to `anon`/`authenticated` are revoked. `pulse_rollup()` is a security-definer function that returns thresholded theme scores to signed-in leadership and admins.

**Tests** (`tests/anonymity.test.ts`, `tests/api.test.ts`, `tests/scoring.test.ts`, `tests/fixes.test.ts`, 46 tests):
- Every department × location × tenure × manager combination (more than 200) is either hidden or has at least 5 responses, and hidden groups return nothing but `{ ok: false, reason }`.
- No shown group can be subtracted from a shown parent to reveal fewer than 5.
- Heatmap hidden cells always total 0 or at least 5, and single-department views agree with the heatmap.
- Trends, "what changed", manager teams, and onboarding and exit surveys all respect the threshold.
- `/api/v1/summary` never returns numbers for a department under 5, for any period.
- Response rows have exactly the allowed keys, and no value matches a person id, email, name, participation id or token hash. Manager keys are hashed.
- A real submission through a link creates one untraceable response and marks participation (day only), and the link then fails.
- Raw API keys and tokens are never stored.
- The SQL schema has no person, user, email or token columns on `responses` or `answers`, and RLS has no read policy on them.
- Two surveys in one month can't let 3 people pass as 6 responses; today's answers on an open survey don't change results; reminders go only to people who haven't answered.
- eNPS maths: promoters 9–10, passives 7–8, detractors 0–6, rounding, skipped answers, and never `-0`.

**Known limits, stated honestly.**
- Comments are shown as written. Someone's writing style or a specific detail could still identify them, so the answer page tells people not to include names.
- The partition rule stops the obvious "total minus the rest" attack, but a determined analyst comparing many periods and filters could still narrow things down. Rounding scores to whole numbers helps, but it's not formal differential privacy.
- The local Outbox shows raw answer links so you can demo answering, which means whoever can see the outbox could answer as someone else (but still never read answers). It is local only. In production, links go by email and aren't stored.

---

## Project layout

```
src/lib/db/          Store interface, LocalStore (.data/db.json), SupabaseStore
src/lib/anonymity.ts threshold rules (pure)
src/lib/results.ts   the only reader of raw responses; scores, heatmap, trends, movers
src/lib/scoring.ts   eNPS and theme maths (pure)
src/lib/surveys.ts   open/close, single-use links, reminders, triggers, daily jobs, submit
src/lib/api.ts       Atlas API v1 handlers (plain Request → Response, unit-tested)
src/lib/library.ts   65 library questions (EN; Hindi for eNPS, the default pulse set and more)
src/lib/seed.ts      fictional demo company
src/app/             landing, /demo, /app/* (admin, leadership, manager, employee), /a/[token] answer page, /api/*
supabase/migrations/ 0001 schema · 0002 RLS · 0003 functions (pulse_submit, pulse_rollup, pulse_purge_old)
tests/               Vitest
public/brand/        mark.svg (placeholder), by-hvt.webp (maker's mark, rendered as a CSS mask)
```

Design: "quiet and safe" (see `../DESIGN-DIRECTION.md` §4). Soft neutral canvas `#F7F6F8`, ink `#1C1A22`, one rose accent `#D9466F`, Geist for UI and Newsreader italic for the human lines, hairlines instead of shadows. The app has a grouped sidebar, a ⌘K command menu, a thin-arc eNPS gauge, theme rows with sparklines and a heatmap whose hidden columns are one locked block. "by HVT" in the footer links to https://harshdev.pages.dev/.

---

## What's not done

- **Supabase adapter:** written against the migrations (generic table mapping, plus `pulse_submit` RPC and a token lookup with `jsonb @>`) but **not yet run against a live Supabase project**. Expect small fixes on first connect. Results are computed in Node from rows read with the service role. Fine for hundreds of people; for thousands, move the aggregation into SQL (`pulse_rollup` is the start) and fill the `rollups` table.
- **Real sign-in:** demo roles only. Supabase Auth plus `memberships.user_id` is modelled in SQL and RLS but not wired into the UI.
- **Email delivery:** invites and reminders go to the `outbox` table (shown in local mode). No email provider (Resend, SES and so on) is plugged in yet; see `deliver()` in `src/lib/surveys.ts`. In production the raw link must not be stored.
- **Webhooks** (`survey.opened`, `survey.closed`, `score.dropped`): tables exist, sending isn't built.
- **Named exit surveys:** exit surveys are always anonymous. A named option needs a separate, clearly labelled table, so it doesn't weaken `responses`.
- **AI comment summary:** not built. Comments have a keyword filter.
- **Manager breakdown for HR** (results by manager side by side): only the manager's own team view exists.
- **Rollups table** isn't populated; every query computes live.
- **Hindi:** for the eNPS, the default pulse set and the answer-page UI (15 of 65 questions). The rest of the library is English only.
