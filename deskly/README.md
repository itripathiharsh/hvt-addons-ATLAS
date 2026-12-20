# Deskly

Desk booking, meeting rooms and visitor passes for hybrid offices in India. Deskly is an add-on for Atlas and also works on its own.

- **Desks.** Book whole days on a live floor map and sit near your team. Repeat bookings are supported. A desk nobody checks in to by the cutoff (11:00 IST by default) is released.
- **Rooms.** A drag-to-book timeline, "find a room now", and a kiosk page for a tablet by the door. A room nobody checks in to within 10 minutes is released.
- **Visitors.** Pre-register a guest and they get a QR pass. The front desk scans it with a phone camera or types the code, and the host gets a "your guest has arrived" email. Visitor data is deleted after the retention period (DPDP).

## Run it

```bash
npm install
npm run dev            # http://localhost:3000 (the workspace preview uses port 3104)
```

Open `/signin` and choose a demo role:

| Role | Who | What they can do |
| --- | --- | --- |
| Employee | Kabir Rao | Book desks and rooms, invite guests |
| Office manager | Arjun | Edit the floor plan, change policies, run the front desk, see analytics |
| Front desk | Lakshmi | Scanner, walk-ins, check-out |
| Admin | Priya | Everything above, plus retention, API keys and the webhook log |

Leave the Supabase variables empty and Deskly runs in **local demo mode**. Data lives in `.data/db.json` and is seeded with a fictional company, Neelgiri Labs, in Bengaluru.

| Command | What it does |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest: the domain rules and regression tests in `tests/` |
| `npm run build` | Production build. Stop the dev server first. |
| `npm run reset-demo` | Reseed the demo data for the current week |
| `npm run jobs [-- --at 2026-12-21T11:05+05:30]` | Run the jobs once, optionally "as of" a given time |

## Environment

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Switch to the Supabase adapter. Leave empty for demo mode. |
| `DESKLY_PUBLIC_URL` | Base URL for pass links and QR codes. Defaults to the request origin. |
| `DESKLY_CRON_SECRET` | Bearer secret for `POST /api/jobs/run`. Optional in demo mode. |
| `DESKLY_DATA_DIR` | Where the local JSON store lives. Default: `.data/`. |

## Jobs

`POST /api/jobs/run` (with `Authorization: Bearer $DESKLY_CRON_SECRET`), or `npm run jobs`, does four things:

1. **No-show release.** At the office's cutoff (IST), desk bookings that were never checked in become `no_show` and the desk is free again. A `desk.no_show` webhook is sent.
2. **Room auto-release.** A booking with no check-in 10 minutes after its start is released. A `room.released` webhook is sent.
3. **Repeat bookings.** Recurring rules are topped up to the booking horizon. They respect the same limits as manual bookings.
4. **Visitor retention.** Personal fields are removed from visits older than `visitor_retention_days` (90 by default). The deletion is written to the audit log.

In demo mode these jobs also run lazily, at most once a minute, whenever an API request comes in. In production, schedule them with `pg_cron`. The SQL functions and a commented-out `cron.schedule` are in the migration.

## Database (Supabase)

`supabase/migrations/20261219000000_deskly_schema.sql` holds the full schema, the row-level security policies and the job functions. Double bookings are prevented by the database itself:

- **Desks.** A unique partial index on `(desk_id, day, half)` for active bookings. A gist exclusion stops a full day overlapping a half day. A person can have only one full-day booking per day.
- **Rooms.** `EXCLUDE USING gist (room_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)` for active bookings (`btree_gist`).
- **Secrets.** `rooms.display_token` and `api_keys.key_hash` are hidden with column grants.

## Atlas API v1

Authenticate with `Authorization: Bearer dk_live_…`. An admin creates keys in **Settings → API keys**. A key is shown once and only its SHA-256 is stored. A missing, invalid or revoked key returns `401`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/me` | The organisation and office behind the key |
| PUT | `/api/v1/people/:external_ref` | Upsert a person from the Atlas roster (`name`, `email`, `team`, `role`). `201` when created, `200` when updated. |
| GET | `/api/v1/bookings?person=&from=&to=` | Desk days. `person` is an Atlas ref. |
| GET | `/api/v1/office-today` | `booked`, `checked_in`, `capacity`, `visitors_expected`, `visitors_inside` |
| GET | `/api/v1/rooms/available?starts_at=&ends_at=&min_capacity=` | Free rooms. Display tokens are never included. |
| POST | `/api/v1/rooms/:id/book` | `title`, `starts_at`, `ends_at`, `organiser_ref`, `attendees_refs[]`, `external_ref`. `201` when booked; `200` with `updated: true` when an existing `external_ref` is moved; `409 room_taken` on overlap. |
| DELETE | `/api/v1/room-bookings/:external_ref` | Cancel. `404` if the booking is unknown. |

Webhook events are `desk.checked_in`, `desk.no_show`, `visitor.arrived`, `room.booked` and `room.released`. In demo mode they are recorded in **Outbox & webhooks** instead of being delivered. Emails are recorded there too.

## Not done yet

- **Real authentication.** Sign-in is demo-only: one click per role, using a cookie. Supabase Auth and Atlas SSO are not wired up.
- **Supabase adapter.** It is partial. The schema, RLS and job functions are written, but the TypeScript adapter returns `501` for most calls. Demo mode is the complete path.
- **Email and webhook delivery.** Nothing is sent. Both go to the outbox table.
- **Supabase Realtime.** Not wired up. Live updates use SSE from the local store.
- **Multiple offices.** The data model supports them, but the UI shows only the first office.
- **Visitors.** No visitor photo capture and no printed badge. The office-rules (NDA) text is accepted at check-in but not stored as a signed document.
