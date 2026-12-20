-- Standup: initial schema (spec §6) with row-level security.
--
-- Column names match src/lib/types.ts exactly, because the Supabase adapter (src/lib/store/supabase.ts)
-- upserts whole rows through PostgREST with the service-role key. The service role bypasses RLS;
-- the policies below are for browser/Atlas clients that use a user JWT (Supabase Auth), where
-- people.auth_user_id links the signed-in user to a person.
--
-- Ids are text so the demo seed ids ("p-meera", "t-payroll") and UUIDs both fit.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ core
create table organisations (
  id          text primary key default gen_random_uuid()::text,
  name        text not null,
  slug        text not null unique,
  created_at  timestamptz not null default now()
);

create table people (
  id            text primary key default gen_random_uuid()::text,
  org_id        text not null references organisations(id) on delete cascade,
  external_ref  text,                                   -- Atlas profile id
  auth_user_id  uuid unique,                            -- Supabase Auth user, for RLS
  email         text not null,
  name          text not null,
  title         text not null default '',
  city          text not null default '',
  timezone      text not null default 'Asia/Kolkata',   -- IANA zone; prompts go out in this zone
  state_code    text,                                   -- KA, MH, TN… for the state holiday list
  active        boolean not null default true,
  unique (org_id, external_ref)
);
create index people_org_idx on people (org_id);

create table memberships (
  org_id     text not null references organisations(id) on delete cascade,
  person_id  text not null references people(id) on delete cascade,
  role       text not null check (role in ('owner', 'admin', 'lead', 'member', 'viewer')),
  primary key (org_id, person_id)
);

create table teams (
  id                  text primary key default gen_random_uuid()::text,
  org_id              text not null references organisations(id) on delete cascade,
  external_ref        text,
  name                text not null,
  lead_id             text references people(id) on delete set null,
  visibility          text not null default 'team' check (visibility in ('team', 'org')),
  summary_recipients  text not null default 'lead' check (summary_recipients in ('lead', 'team')),
  unique (org_id, external_ref)
);

create table team_members (
  team_id    text not null references teams(id) on delete cascade,
  person_id  text not null references people(id) on delete cascade,
  primary key (team_id, person_id)
);
create index team_members_person_idx on team_members (person_id);

create table schedules (
  team_id       text primary key references teams(id) on delete cascade,
  weekdays      int[] not null default '{1,2,3,4,5}',   -- ISO: 1 = Monday … 7 = Sunday
  prompt_time   text not null default '09:30' check (prompt_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),  -- each person's local time
  summary_time  text not null default '11:00' check (summary_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'), -- the lead's local time; answers lock then
  questions     jsonb not null default '[]',              -- extra questions, at most 2 (5 in total)
  mood_enabled  boolean not null default true,
  check (jsonb_array_length(questions) <= 2)
);

create table holidays (
  id          text primary key default gen_random_uuid()::text,
  org_id      text references organisations(id) on delete cascade,  -- null = national/state library
  state_code  text,                                                  -- null = national
  day         date not null,
  name        text not null,
  verify      boolean not null default false
);
create index holidays_day_idx on holidays (day);

create table absences (
  id         text primary key default gen_random_uuid()::text,
  person_id  text not null references people(id) on delete cascade,
  day        date not null,
  source     text not null check (source in ('atlas_leave', 'manual')),
  note       text,
  unique (person_id, day, source)
);

-- ------------------------------------------------------------------ check-ins
create table checkins (
  id                 text primary key default gen_random_uuid()::text,
  team_id            text not null references teams(id) on delete cascade,
  person_id          text not null references people(id) on delete cascade,
  day                date not null,
  answers            jsonb not null default '{"yesterday":"","today":"","extra":[]}',
  mood               int check (mood between 1 and 5),
  prompted_at        timestamptz,
  submitted_at       timestamptz,
  updated_at         timestamptz,
  edited_after_lock  boolean not null default false,
  status             text not null default 'pending' check (status in ('pending', 'submitted', 'skipped')),
  skip_reason        text,
  unique (team_id, person_id, day)   -- the key that makes the 15-minute scheduler idempotent
);
create index checkins_team_day_idx on checkins (team_id, day);
-- Search across standups ("bank file", "invoice bug").
create index checkins_search_idx on checkins using gin (to_tsvector('simple', coalesce(answers->>'yesterday', '') || ' ' || coalesce(answers->>'today', '')));

create table checkin_tasks (
  checkin_id      text not null references checkins(id) on delete cascade,
  task_ref        text not null,           -- Atlas task id
  title_snapshot  text not null,
  kind            text not null check (kind in ('yesterday', 'today')),
  primary key (checkin_id, task_ref, kind)
);

create table person_tasks (                -- open Atlas tasks pushed with PUT /api/v1/people/:ref/tasks
  person_id     text not null references people(id) on delete cascade,
  task_ref      text not null,
  title         text not null,
  project_ref   text,
  project_name  text,
  updated_at    timestamptz not null default now(),
  primary key (person_id, task_ref)
);

create table blockers (
  id               text primary key default gen_random_uuid()::text,
  team_id          text not null references teams(id) on delete cascade,
  checkin_id       text references checkins(id) on delete set null,
  raised_by        text not null references people(id) on delete cascade,
  text             text not null,
  unblocker_id     text references people(id) on delete set null,
  severity         text not null check (severity in ('slow', 'blocked')),
  status           text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  opened_on        date not null,
  created_at       timestamptz not null default now(),
  acknowledged_at  timestamptz,
  resolved_at      timestamptz,
  resolved_by      text references people(id) on delete set null,
  resolution_note  text,
  project_ref      text,                   -- Atlas project id, for project health
  carried_days     int not null default 0,
  last_carried_on  date
);
create index blockers_team_status_idx on blockers (team_id, status);
create index blockers_project_idx on blockers (project_ref) where status <> 'resolved';

create table prompt_tokens (               -- single person, single day; only the SHA-256 is stored
  id          text primary key default gen_random_uuid()::text,
  person_id   text not null references people(id) on delete cascade,
  team_id     text not null references teams(id) on delete cascade,
  day         date not null,
  token_hash  text not null unique,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz
);

create table summaries (
  id       text primary key default gen_random_uuid()::text,
  team_id  text not null references teams(id) on delete cascade,
  day      date not null,
  body_md  text not null,
  ai_body  text,
  sent_at  timestamptz not null default now(),
  unique (team_id, day)                    -- one digest per team per day
);

create table outbox (                      -- queued email; a mail sender drains it
  id            text primary key default gen_random_uuid()::text,
  kind          text not null check (kind in ('prompt', 'summary', 'blocker')),
  "to"          text not null,
  to_person_id  text references people(id) on delete set null,
  subject       text not null,
  body          text not null,
  link          text,
  created_at    timestamptz not null default now()
);

-- ------------------------------------------------------------------ integrations
create table api_keys (                    -- prefix 'su_live_'; only the SHA-256 is stored, the key is shown once
  id            text primary key default gen_random_uuid()::text,
  org_id        text not null references organisations(id) on delete cascade,
  name          text not null,
  prefix        text not null,
  key_hash      text not null unique,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);

create table webhook_endpoints (
  id          text primary key default gen_random_uuid()::text,
  org_id      text not null references organisations(id) on delete cascade,
  url         text not null,
  secret      text not null,               -- signs Standup-Signature: t=…,v1=HMAC_SHA256(secret, t.body)
  events      text[] not null,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table webhook_deliveries (
  id             text primary key default gen_random_uuid()::text,
  endpoint_id    text not null references webhook_endpoints(id) on delete cascade,
  event          text not null,
  payload        jsonb not null,
  status         text not null default 'pending' check (status in ('pending', 'sending', 'delivered', 'failed')),
  claimed_at     timestamptz,
  response_code  int,
  attempts       int not null default 0,
  created_at     timestamptz not null default now()
);
create index webhook_deliveries_status_idx on webhook_deliveries (status);

create table audit_log (
  id      text primary key default gen_random_uuid()::text,
  org_id  text not null references organisations(id) on delete cascade,
  actor   text not null,
  action  text not null,
  detail  text not null default '',
  at      timestamptz not null default now()
);

-- ------------------------------------------------------------------ RLS helpers
-- security definer so they can read people/memberships without recursing into those tables' policies.
create or replace function su_me() returns text language sql stable security definer set search_path = public as $$
  select id from people where auth_user_id = auth.uid() and active limit 1
$$;

create or replace function su_org() returns text language sql stable security definer set search_path = public as $$
  select org_id from people where auth_user_id = auth.uid() and active limit 1
$$;

create or replace function su_role() returns text language sql stable security definer set search_path = public as $$
  select m.role from memberships m join people p on p.id = m.person_id and p.org_id = m.org_id
  where p.auth_user_id = auth.uid() limit 1
$$;

create or replace function su_is_admin() returns boolean language sql stable as $$
  select coalesce(su_role() in ('owner', 'admin'), false)
$$;

-- Can the current user read this team's standups? Owners/admins/viewers: any team in their org.
-- Leads and members: their own teams, plus teams whose visibility is 'org'.
create or replace function su_can_see_team(t text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from teams tm
    where tm.id = t and tm.org_id = su_org() and (
      su_role() in ('owner', 'admin', 'viewer')
      or tm.visibility = 'org'
      or tm.lead_id = su_me()
      or exists (select 1 from team_members x where x.team_id = tm.id and x.person_id = su_me())
    )
  )
$$;

-- Admins of the org, or the team's lead.
create or replace function su_can_manage_team(t text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from teams tm where tm.id = t and tm.org_id = su_org() and (su_is_admin() or tm.lead_id = su_me()))
$$;

-- ------------------------------------------------------------------ RLS
alter table organisations      enable row level security;
alter table people             enable row level security;
alter table memberships        enable row level security;
alter table teams              enable row level security;
alter table team_members       enable row level security;
alter table schedules          enable row level security;
alter table holidays           enable row level security;
alter table absences           enable row level security;
alter table checkins           enable row level security;
alter table checkin_tasks      enable row level security;
alter table person_tasks       enable row level security;
alter table blockers           enable row level security;
alter table prompt_tokens      enable row level security;
alter table summaries          enable row level security;
alter table outbox             enable row level security;
alter table api_keys           enable row level security;
alter table webhook_endpoints  enable row level security;
alter table webhook_deliveries enable row level security;
alter table audit_log          enable row level security;

-- Org-wide directory: anyone in the org can read it; admins change it.
create policy org_read on organisations for select using (id = su_org());
create policy people_read on people for select using (org_id = su_org());
create policy people_admin on people for all using (org_id = su_org() and su_is_admin()) with check (org_id = su_org() and su_is_admin());
create policy memberships_read on memberships for select using (org_id = su_org());
create policy memberships_admin on memberships for all using (org_id = su_org() and su_is_admin()) with check (org_id = su_org() and su_is_admin());

-- Teams: visible per su_can_see_team; admins create/delete, leads edit their own team.
create policy teams_read on teams for select using (su_can_see_team(id));
create policy teams_admin on teams for all using (org_id = su_org() and su_is_admin()) with check (org_id = su_org() and su_is_admin());
create policy teams_lead_update on teams for update using (lead_id = su_me()) with check (lead_id = su_me() and org_id = su_org());
create policy team_members_read on team_members for select using (su_can_see_team(team_id));
create policy team_members_manage on team_members for all using (su_can_manage_team(team_id)) with check (su_can_manage_team(team_id));
create policy schedules_read on schedules for select using (su_can_see_team(team_id));
create policy schedules_manage on schedules for all using (su_can_manage_team(team_id)) with check (su_can_manage_team(team_id));

-- Holidays: the national/state library is readable by every signed-in user; company holidays by the org.
create policy holidays_read on holidays for select using (auth.uid() is not null and (org_id is null or org_id = su_org()));
create policy holidays_admin on holidays for all using (org_id = su_org() and su_is_admin()) with check (org_id = su_org() and su_is_admin());

-- Absences: your own, plus the people in teams you manage. You can add/remove your own manual days off.
create policy absences_read on absences for select using (
  person_id = su_me()
  or su_is_admin() and exists (select 1 from people p where p.id = person_id and p.org_id = su_org())
  or exists (select 1 from team_members x where x.person_id = absences.person_id and su_can_manage_team(x.team_id))
);
create policy absences_own on absences for all using (person_id = su_me() and source = 'manual') with check (person_id = su_me() and source = 'manual');

-- Check-ins: readable by anyone who can see the team; only the person writes their own, never someone else's.
-- (Viewers are read-only: they get no write policy.)
create policy checkins_read on checkins for select using (su_can_see_team(team_id));
create policy checkins_own_write on checkins for insert with check (person_id = su_me() and coalesce(su_role(), '') <> 'viewer');
create policy checkins_own_update on checkins for update using (person_id = su_me() and coalesce(su_role(), '') <> 'viewer') with check (person_id = su_me());
create policy checkin_tasks_read on checkin_tasks for select using (exists (select 1 from checkins c where c.id = checkin_id and su_can_see_team(c.team_id)));
create policy checkin_tasks_own on checkin_tasks for all using (exists (select 1 from checkins c where c.id = checkin_id and c.person_id = su_me())) with check (exists (select 1 from checkins c where c.id = checkin_id and c.person_id = su_me()));
create policy person_tasks_own on person_tasks for select using (person_id = su_me());

-- Blockers: readable with the team; the raiser, the unblocker and the team's managers can change status.
create policy blockers_read on blockers for select using (su_can_see_team(team_id));
create policy blockers_raise on blockers for insert with check (raised_by = su_me() and su_can_see_team(team_id) and coalesce(su_role(), '') <> 'viewer');
create policy blockers_update on blockers for update using (
  coalesce(su_role(), '') <> 'viewer' and (raised_by = su_me() or unblocker_id = su_me() or su_can_manage_team(team_id))
) with check (su_can_see_team(team_id));

-- Digests: readable with the team.
create policy summaries_read on summaries for select using (su_can_see_team(team_id));

-- Admin-only integration settings. The key hash and webhook secret are still never selected by the app UI.
create policy api_keys_admin on api_keys for all using (org_id = su_org() and su_is_admin()) with check (org_id = su_org() and su_is_admin());
create policy webhooks_admin on webhook_endpoints for all using (org_id = su_org() and su_is_admin()) with check (org_id = su_org() and su_is_admin());
create policy deliveries_admin on webhook_deliveries for select using (exists (select 1 from webhook_endpoints e where e.id = endpoint_id and e.org_id = su_org() and su_is_admin()));
create policy audit_admin on audit_log for select using (org_id = su_org() and su_is_admin());

-- prompt_tokens and outbox have RLS on and no policies: only the server (service role) touches them.
