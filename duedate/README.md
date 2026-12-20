# Duedate — statutory compliance calendar (By HVT)

A standalone Next.js (App Router, TypeScript) app and a premium add-on for Atlas. It works out which Indian statutory filings apply to a company (PF, ESI, TDS, PT, LWF and others), puts them on a calendar with owners and reminders, and keeps proof of filing.

> Based on official sources — verify before filing. **None of the starter rules has been checked yet.** Every rule has `verified_on = null` and shows as "To verify — check the official source".

## Run it locally (no credentials needed)

```
npm install
npm run dev -- --port 3101     # or the duedate-dev launch config
npm test                       # Vitest: computeDueDate + isApplicable
npm run typecheck
npm run build
```

When it first runs, it seeds `.data/db.json` with a **fictional** company, Kaveri AgroTech Pvt Ltd: 41 staff in Karnataka, 12 in Maharashtra, and December 2026 obligations in mixed states. To reset the demo, delete `.data/`. Sign in at `/signin` with one click as the owner, preparer, reviewer or CA. No passwords. You can also start a fresh, empty company to go through onboarding.

## Env vars (see `.env.example`)
| Var | Purpose |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Use these together to switch the data layer from the local JSON store to Supabase |
| `SUPABASE_PROOF_BUCKET` | Private storage bucket (default `proofs`) |
| `DUEDATE_SECRET` | Signs session cookies and 10-minute proof links. **Required in production** |
| `DUEDATE_BASE_URL` | Base for the `url` fields in the API and the iCal feed |
| `CRON_SECRET` | Bearer token for `POST /api/cron/daily`. Run it at 07:00 IST |
| `SMTP_*` | Optional reminder email. Without it, reminders go only to the in-app inbox |

## Layout
- `src/lib/engine/rules.ts` contains `computeDueDate`, `isApplicable` and the period logic. All of it is pure and unit-tested.
- `src/lib/engine/starter-pack.ts` is the §7 rule pack as data.
- `src/lib/data/` is the single data layer: `db()` → `LocalStore` (`.data/db.json`) or `SupabaseStore`.
- `src/lib/services/` covers the generator (idempotent), applicability/facts, the workflow, summary, API keys, webhooks, reminders and the penalty estimate.
- `supabase/migrations/` holds the schema plus RLS. The append-only audit log is enforced by a trigger. `supabase/tests/rls_isolation.sql` checks that one organisation can't read another's data.
- Dates are `DATE`/`YYYY-MM-DD` in IST, and `toISOString()` is never used.

## API contract for Atlas
Auth is `Authorization: Bearer dd_live_…`. Create keys in **Settings → API keys & webhooks**. Each key is stored as a SHA-256 hash and shown only once. Results are scoped to the key's organisation. Errors look like `{ error: { code, message } }`, and a missing or invalid key gets 401.

- `GET /api/v1/me` → `{ org: {id,name}, entities: [{id, legal_name}] }`
- `GET /api/v1/obligations?from&to&status=upcoming,overdue&entity_id&category&state_code&limit&offset` → `{ data: [{ id, title, rule_key, category, state_code, period_label, due_date, original_due_date, status, owner:{name,email}, rule_verified_on, url }], pagination: { total } }`
- `GET /api/v1/summary?as_of=YYYY-MM-DD` → `{ due_this_week, overdue, filed_this_month, late_this_fy, compliance_score, next: [≤5 open items, overdue first] }`
- `POST /api/v1/facts` with `{ entity_id?, as_of, headcount_total, by_state:{KA:41}, esi_eligible, payroll:{period,gross_total,tds_total} }` → `{ ok, applicability_changed, added, removed }`
- `POST /api/v1/obligations/:id/file` with `{ filed_on, reference_no, amount_paid }`. The proof upload stays in Duedate.
- Webhooks: `POST` JSON with `X-Duedate-Signature: sha256=<HMAC-SHA256(raw body, endpoint secret)>`. There are 3 attempts with backoff, and every delivery is recorded. Events: `obligation.due_soon|overdue|filed|verified|extended`, `applicability.changed`.
- iCal: `/api/ical/<token>.ics`. Create the link in Settings → General.

Period labels: `2026-11` (month), `2026-Q3` (FY quarter, Oct–Dec 2026), `2026-H1`, `FY2026-27`.

## Not done yet
- **Supabase Auth** (email, password and Google sign-in) and inviting people by email are not wired. The app uses demo sign-in. The Supabase data and storage adapter is written but **untested against a live project**, and there is no SQL seed for the starter rules yet.
- From Phase 3: the CA multi-client workspace, auditor ZIP export, PDF/CSV reports, the weekly digest, more PT/LWF states and the super-admin screens. Extensions can be recorded by the owner in this demo only.
- Every rule must still be verified against its source before launch.
- Placeholder logo: `public/brand/mark.svg`.
