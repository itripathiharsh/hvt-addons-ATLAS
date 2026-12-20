# Hirewise

A careers site and employee referral programme for Indian companies. An add-on for Atlas, by HVT.

- **Public careers site** per company (`/c/<slug>`, or `<slug>.<root domain>`): job list with filters, job pages with Google `JobPosting` JSON-LD rendered on the server, a mobile-first apply form with resume upload, and a status page for candidates.
- **Referrals**: a personal link per employee (and per role), first-touch credit for 90 days per candidate email, bonus rules by department and level with a cap per financial year, a bonus that becomes payable after probation, and a leaderboard.
- **Admin app** (`/app`): overview, candidate inbox with preview, jobs, referral programme, careers site settings, API keys and webhooks, and an email outbox for demo mode.

## Run it

```bash
npm install
npm run dev -- --port 3102     # http://localhost:3102
```

With no environment variables it runs in **local demo mode**: data lives in `.data/db.json`, resumes in `.data/uploads/` (never served directly), and sign-in is one click per demo role at `/login` (admin, recruiter, hiring manager, employee). The data is fictional (Sahyadri Labs, Pune). To reset the demo, stop the server and delete `.data/db.json`; it is reseeded on the next request.

```bash
npm run seed        # wipe the demo store; it re-seeds on the next request
npm run typecheck   # tsc --noEmit
npm test            # vitest (domain rules + regression tests)
npm run build       # production build (stop the dev server first: both write .next)
```

## Environment variables

See `.env.example`. All are optional locally.

| Variable | What it does |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Public base URL for emails, JSON-LD and API responses. Default `http://localhost:3102`. |
| `HIREWISE_ROOT_DOMAIN` | Serve careers sites at `<slug>.<root>` (middleware rewrite). |
| `HIREWISE_SECRET` | Signs session cookies and resume links. **Required in production.** Locally a random one is kept in `.data/secret`. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_RESUME_BUCKET` | Use Supabase (Postgres + private Storage) instead of the JSON store. Migrations are in `supabase/migrations`. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile on the apply form (only when both are set). |
| `RESEND_API_KEY`, `EMAIL_FROM` | Send email with Resend. Without it, emails are kept in the outbox at `/app/outbox`. |
| `CRON_SECRET` | Protects `GET /api/cron/daily` (send `Authorization: Bearer <CRON_SECRET>`). |

The daily cron deletes applicants past `retain_until` (DPDP, logged), expires unused referrals, emits `referral.bonus_due`, and closes jobs past `valid_through`.

## Atlas API contract (v1)

Auth: `Authorization: Bearer hw_live_<32 chars>`. Create keys in **Settings → API & webhooks**; a key is shown once and only its SHA-256 hash is stored. A missing, malformed, unknown or revoked key gets `401`. Keys are scoped to one organisation and rate-limited to 600 requests a minute. Errors look like `{ "error": { "code": "…", "message": "…" } }`.

| Method & path | Body / query | Notes |
|---|---|---|
| `GET /api/v1/me` | | Organisation, key and counts. |
| `PUT /api/v1/jobs/:external_ref` | `{ title, department, location \| locations[], remote, type, description \| description_html, status, level, experience_min/max, salary_min_lpa/max_lpa, show_salary, skills[], valid_through, hiring_manager_email }` | Upsert by Atlas `job_openings.id`. `status`: `open`, `on_hold`, `closed`, `draft` (or Hirewise names). `201` on create, `200` on update, `422` on an unknown status. HTML is sanitised. |
| `GET /api/v1/jobs/:external_ref` | | One job. |
| `GET /api/v1/jobs` | `?status=published,paused` | |
| `GET /api/v1/applicants` | `?since=2026-12-01&job_ref=…&status=received,in_review&limit=100` | Each applicant includes `resume_url`, a signed link that expires in 1 hour. |
| `GET /api/v1/applicants/:id` | | `:id` is the Hirewise id or the Atlas `external_ref`. |
| `PATCH /api/v1/applicants/:id` | `{ status \| stage, external_ref }` | Atlas stages map: applied → received, screening → in_review, technical/offer → shortlisted, hired, rejected, withdrawn. `hired` moves a linked referral to `bonus_pending` with `bonus_payable_on` = hire date + probation days. A hire that is later withdrawn or rejected drops an unpaid bonus. |
| `GET /api/v1/referrals` | `?status=hired,bonus_pending` | Includes the referrer. Never includes rejection reasons. |
| `PATCH /api/v1/referrals/:id` | `{ status: "bonus_paid", paid_on: "YYYY-MM-DD" }` | Only `bonus_paid` can be set; `409` unless the referral is `bonus_pending`. |
| `PUT /api/v1/employees/:email` | `{ name, department, level, active }` | Creates or updates an employee and returns their referral link. Existing roles are never downgraded; people who are not members of the key's organisation are not edited. |
| `GET /api/v1/resumes/:id?exp&sig` | | The signed resume link from the payloads above. |

### Webhooks

Add endpoints in Settings. Events: `applicant.created`, `referral.created`, `referral.bonus_due`, `job.closed`. Each delivery is a JSON `POST` with `X-Hirewise-Signature: sha256=<hex HMAC-SHA256 of the raw body with the endpoint secret>` and `X-Hirewise-Delivery`. Failed deliveries are retried 3 times (after 1, 4 and 16 seconds) and every attempt is logged. Only public `https://` URLs are allowed (localhost too, in local demo mode).

## Rules worth knowing

- Attribution: the first referral for a candidate email that is still inside its window keeps the credit, even if they later arrive through someone else's link. A candidate who applied on their own first is not credited to anyone. No self-referrals; deactivated employees stop earning credit.
- Apply flow: honeypot field (bots get a fake success and nothing is stored), 8 applications per IP per 10 minutes, optional Turnstile, resumes checked by their bytes (PDF / DOCX, 5 MB), one active application per email per job.
- Resumes are never public: staff see them at `/api/resume/…` only when signed in (hiring managers only for their own jobs), and Atlas gets 1-hour signed links.
- Hiring managers only see their own jobs and candidates (and counts, search and referral stats are scoped the same way).

## Not done yet

- **Real authentication.** Demo mode uses one-click role sign-in with a signed cookie. Production needs Supabase Auth (or Atlas SSO) wired into `getSession()` in `src/lib/auth.ts`.
- **The Supabase adapter is untested end to end** in this prototype; everything above was exercised against the local JSON store.
- Rate limiting is in memory per server instance and keyed on `X-Forwarded-For`; behind a proxy that does not overwrite that header it can be bypassed. Use a shared store (e.g. Upstash) in production.
- Webhook retries run in the request process (fire and forget); a queue would survive restarts.
- Not built from the spec: the site builder's live preview, cover image and team photo uploads, extra themes, custom domains (CNAME), the embeddable `<script>` widget, campus drive pages and CSV import, a rich-text (Tiptap) editor, a team management screen, and per-source analytics beyond the overview.
- Google's Rich Results Test was not run against a public URL (the JSON-LD was checked by hand against Google's required fields).
