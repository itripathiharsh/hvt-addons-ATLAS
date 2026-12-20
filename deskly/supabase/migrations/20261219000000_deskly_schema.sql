-- Deskly schema (spec §6) with row-level security.
--
-- Double bookings are rejected by Postgres itself, not only by the app:
--   * desks:  a partial UNIQUE index on (desk_id, day, half) for active bookings,
--             plus one active full-day booking per person per day;
--   * rooms:  an EXCLUDE constraint (btree_gist + tstzrange) so two active
--             bookings of the same room can never overlap.
-- All wall-clock times are Asia/Kolkata. Desk days are DATE; room slots are timestamptz.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
create type deskly_role as enum ('owner', 'admin', 'office_manager', 'front_desk', 'employee');
create type desk_half as enum ('full', 'am', 'pm');
create type desk_booking_status as enum ('booked', 'checked_in', 'released', 'cancelled', 'no_show');
create type room_booking_status as enum ('booked', 'checked_in', 'released', 'cancelled');
create type visitor_status as enum ('expected', 'checked_in', 'checked_out', 'cancelled', 'denied');

-- ---------------------------------------------------------------- tenancy
create table organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  visitor_retention_days int not null default 90 check (visitor_retention_days between 1 and 365),
  nda_required boolean not null default false,
  nda_text text not null default '',
  created_at timestamptz not null default now()
);

create table people (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations (id) on delete cascade,
  external_ref text,                         -- Atlas profile id
  email text not null,
  name text not null,
  team text not null default 'General',
  photo_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, external_ref),
  unique (org_id, email)
);

create table memberships (
  org_id uuid not null references organisations (id) on delete cascade,
  person_id uuid not null references people (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role deskly_role not null default 'employee',
  office_id uuid,                            -- office managers / front desk: their office
  primary key (org_id, user_id)
);
create index memberships_person on memberships (person_id);

-- ---------------------------------------------------------------- places
create table offices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations (id) on delete cascade,
  name text not null,
  city text not null,
  address text not null default '',
  map_url text not null default '',
  timezone text not null default 'Asia/Kolkata',
  checkin_opens time not null default '08:00',
  checkin_cutoff time not null default '11:00',
  capacity_pct int not null default 100 check (capacity_pct between 10 and 100)
);
alter table memberships add constraint memberships_office_fk foreign key (office_id) references offices (id) on delete set null;

create table floors (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references offices (id) on delete cascade,
  name text not null,
  plan_image_path text,                      -- Supabase Storage path
  width int not null default 1200,
  height int not null default 720,
  sort int not null default 0
);

create table zones (
  id uuid primary key default gen_random_uuid(),
  floor_id uuid not null references floors (id) on delete cascade,
  name text not null,
  color text not null default '#4C9BFF',
  x int not null default 0, y int not null default 0, w int not null default 200, h int not null default 200,
  reserved_team text,
  reserved_days smallint[] not null default '{}'   -- 0 = Sun … 6 = Sat
);

create table desks (
  id uuid primary key default gen_random_uuid(),
  floor_id uuid not null references floors (id) on delete cascade,
  zone_id uuid references zones (id) on delete set null,
  code text not null,
  x int not null, y int not null, rotation int not null default 0,
  amenities text[] not null default '{}',
  kind text not null default 'hot' check (kind in ('hot', 'assigned')),
  assigned_person_id uuid references people (id) on delete set null,
  active boolean not null default true
);
create unique index desks_code_per_floor on desks (floor_id, code) where active;

create table rooms (
  id uuid primary key default gen_random_uuid(),
  floor_id uuid not null references floors (id) on delete cascade,
  name text not null,
  x int not null, y int not null, w int not null, h int not null,
  capacity int not null check (capacity > 0),
  amenities text[] not null default '{}',
  bookable_by jsonb,                         -- null = everyone, else {"teams": [...]}
  display_token text not null unique default encode(gen_random_bytes(18), 'base64'),
  active boolean not null default true
);

-- ---------------------------------------------------------------- bookings
create table recurring_bookings (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references people (id) on delete cascade,
  desk_id uuid references desks (id) on delete set null,   -- null = any desk in the zone
  zone_id uuid references zones (id) on delete set null,
  weekdays smallint[] not null check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(weekdays) > 0),
  from_day date not null,
  until_day date check (until_day is null or until_day >= from_day),
  created_at timestamptz not null default now(),
  check (desk_id is not null or zone_id is not null)
);

create table desk_bookings (
  id uuid primary key default gen_random_uuid(),
  desk_id uuid not null references desks (id) on delete cascade,
  person_id uuid not null references people (id) on delete cascade,
  day date not null,
  half desk_half not null default 'full',
  status desk_booking_status not null default 'booked',
  checked_in_at timestamptz,
  source text not null default 'web' check (source in ('web', 'atlas', 'recurring')),
  recurring_id uuid references recurring_bookings (id) on delete set null,
  created_at timestamptz not null default now()
);
-- Spec §6: UNIQUE (desk_id, day, half) WHERE status IN ('booked','checked_in').
create unique index desk_bookings_no_double
  on desk_bookings (desk_id, day, half)
  where status in ('booked', 'checked_in');
-- A full-day booking also blocks the AM and PM halves of the same desk (and vice versa).
alter table desk_bookings add constraint desk_bookings_no_half_overlap
  exclude using gist (
    desk_id with =,
    daterange(day, day + 1, '[)') with &&,
    (case when half = 'full' then 0 else 1 end) with <>
  ) where (status in ('booked', 'checked_in'));
-- One active full-day desk per person per day.
create unique index desk_bookings_one_per_person
  on desk_bookings (person_id, day)
  where status in ('booked', 'checked_in') and half = 'full';
create index desk_bookings_day on desk_bookings (day) where status in ('booked', 'checked_in');

create table room_bookings (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms (id) on delete cascade,
  person_id uuid not null references people (id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  attendees uuid[] not null default '{}',
  status room_booking_status not null default 'booked',
  checked_in_at timestamptz,
  external_ref text,                         -- Atlas meeting id
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '12 hours'),
  -- Spec §6: no overlapping active bookings per room. Half-open, so back-to-back is fine.
  constraint room_bookings_no_overlap exclude using gist (
    room_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('booked', 'checked_in'))
);
create unique index room_bookings_external_ref on room_bookings (external_ref) where external_ref is not null and status in ('booked', 'checked_in');

-- ---------------------------------------------------------------- visitors (personal data: DPDP Act)
create table visitors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations (id) on delete cascade,
  office_id uuid not null references offices (id) on delete cascade,
  host_person_id uuid not null references people (id),
  name text not null,
  email text,
  phone text,
  company text,
  purpose text,
  expected_at timestamptz not null,
  pass_token_hash text not null unique,      -- sha256 of the pass code; the code itself is never stored
  status visitor_status not null default 'expected',
  walk_in boolean not null default false,
  walk_in_approval text check (walk_in_approval in ('pending', 'approved')),
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  nda_accepted_at timestamptz,
  delete_after date not null,
  personal_data_deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index visitors_office_day on visitors (office_id, expected_at);
create index visitors_retention on visitors (delete_after) where personal_data_deleted_at is null;

-- ---------------------------------------------------------------- policy, stats, integration
create table policies (
  org_id uuid not null references organisations (id) on delete cascade,
  office_id uuid primary key references offices (id) on delete cascade,
  max_days_ahead int not null default 14 check (max_days_ahead between 1 and 60),
  max_bookings_per_week int not null default 5 check (max_bookings_per_week between 1 and 7),
  office_days_target int not null default 3 check (office_days_target between 1 and 7)
);

create table daily_stats (
  office_id uuid not null references offices (id) on delete cascade,
  day date not null,
  desks_booked int not null default 0,
  desks_used int not null default 0,
  no_shows int not null default 0,
  rooms_booked_hours numeric(6,1) not null default 0,
  rooms_used_hours numeric(6,1) not null default 0,
  visitors int not null default 0,
  primary key (office_id, day)
);

create table api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations (id) on delete cascade,
  name text not null,
  prefix text not null,                      -- 'dk_live_xxxx', shown in the UI
  key_hash text not null unique,             -- sha256 of the full key; the key is shown once
  created_by uuid references people (id),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  check (prefix like 'dk_live_%')
);

create table webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations (id) on delete cascade,
  url text not null check (url like 'https://%'),
  secret_hash text not null,
  events text[] not null default array['desk.checked_in','desk.no_show','visitor.arrived','room.booked','room.released'],
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid not null references webhook_endpoints (id) on delete cascade,
  event text not null,
  payload jsonb not null,
  status int,
  attempts int not null default 0,
  next_attempt_at timestamptz default now(),
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);

create table outbox (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations (id) on delete cascade,
  channel text not null check (channel in ('email', 'in_app')),
  to_person_id uuid references people (id) on delete cascade,
  to_email text,
  subject text not null,
  body text not null,
  link text,
  kind text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz
);

create table audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null references organisations (id) on delete cascade,
  actor text not null,
  action text not null,
  detail text not null default '',
  at timestamptz not null default now()
);

-- ---------------------------------------------------------------- RLS helpers
-- Security definer so policies can read memberships without recursing into RLS.
create or replace function deskly_org_ids() returns setof uuid
  language sql stable security definer set search_path = public as $$
  select org_id from memberships where user_id = auth.uid()
$$;

create or replace function deskly_role_in(org uuid) returns deskly_role
  language sql stable security definer set search_path = public as $$
  select role from memberships where user_id = auth.uid() and org_id = org
$$;

create or replace function deskly_person_id(org uuid) returns uuid
  language sql stable security definer set search_path = public as $$
  select person_id from memberships where user_id = auth.uid() and org_id = org
$$;

create or replace function deskly_is_manager(org uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(deskly_role_in(org) in ('owner', 'admin', 'office_manager'), false)
$$;

create or replace function deskly_is_front_desk(org uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(deskly_role_in(org) in ('owner', 'admin', 'office_manager', 'front_desk'), false)
$$;

create or replace function deskly_office_org(office uuid) returns uuid
  language sql stable security definer set search_path = public as $$
  select org_id from offices where id = office
$$;

create or replace function deskly_floor_org(floor uuid) returns uuid
  language sql stable security definer set search_path = public as $$
  select o.org_id from floors f join offices o on o.id = f.office_id where f.id = floor
$$;

-- ---------------------------------------------------------------- RLS
alter table organisations enable row level security;
alter table people enable row level security;
alter table memberships enable row level security;
alter table offices enable row level security;
alter table floors enable row level security;
alter table zones enable row level security;
alter table desks enable row level security;
alter table rooms enable row level security;
alter table recurring_bookings enable row level security;
alter table desk_bookings enable row level security;
alter table room_bookings enable row level security;
alter table visitors enable row level security;
alter table policies enable row level security;
alter table daily_stats enable row level security;
alter table api_keys enable row level security;
alter table webhook_endpoints enable row level security;
alter table webhook_deliveries enable row level security;
alter table outbox enable row level security;
alter table audit_log enable row level security;

-- Members see their organisation; admins edit it.
create policy org_read on organisations for select using (id in (select deskly_org_ids()));
create policy org_admin on organisations for update using (deskly_role_in(id) in ('owner', 'admin'));

-- Everyone in the org sees who's who (the map shows names); only admins edit the roster (Atlas syncs with the service role).
create policy people_read on people for select using (org_id in (select deskly_org_ids()));
create policy people_admin on people for all using (deskly_role_in(org_id) in ('owner', 'admin')) with check (deskly_role_in(org_id) in ('owner', 'admin'));

create policy memberships_self on memberships for select using (user_id = auth.uid() or deskly_role_in(org_id) in ('owner', 'admin'));
create policy memberships_admin on memberships for all using (deskly_role_in(org_id) in ('owner', 'admin')) with check (deskly_role_in(org_id) in ('owner', 'admin'));

-- Places: everyone reads, managers edit.
create policy offices_read on offices for select using (org_id in (select deskly_org_ids()));
create policy offices_manage on offices for all using (deskly_is_manager(org_id)) with check (deskly_is_manager(org_id));
create policy floors_read on floors for select using (deskly_office_org(office_id) in (select deskly_org_ids()));
create policy floors_manage on floors for all using (deskly_is_manager(deskly_office_org(office_id))) with check (deskly_is_manager(deskly_office_org(office_id)));
create policy zones_read on zones for select using (deskly_floor_org(floor_id) in (select deskly_org_ids()));
create policy zones_manage on zones for all using (deskly_is_manager(deskly_floor_org(floor_id))) with check (deskly_is_manager(deskly_floor_org(floor_id)));
create policy desks_read on desks for select using (deskly_floor_org(floor_id) in (select deskly_org_ids()));
create policy desks_manage on desks for all using (deskly_is_manager(deskly_floor_org(floor_id))) with check (deskly_is_manager(deskly_floor_org(floor_id)));
create policy rooms_read on rooms for select using (deskly_floor_org(floor_id) in (select deskly_org_ids()));
create policy rooms_manage on rooms for all using (deskly_is_manager(deskly_floor_org(floor_id))) with check (deskly_is_manager(deskly_floor_org(floor_id)));
-- display_token is a kiosk credential: hide the column from client roles.
-- (A column-level revoke does nothing while a table-level grant exists, so re-grant column by column.)
revoke select on rooms from anon, authenticated;
grant select (id, floor_id, name, x, y, w, h, capacity, amenities, bookable_by, active) on rooms to authenticated;

-- Desk bookings: everyone sees the day's map; you write your own; managers write any.
create policy desk_bookings_read on desk_bookings for select
  using (deskly_floor_org((select floor_id from desks d where d.id = desk_id)) in (select deskly_org_ids()));
create policy desk_bookings_own on desk_bookings for insert
  with check (person_id = deskly_person_id(deskly_floor_org((select floor_id from desks d where d.id = desk_id))));
create policy desk_bookings_own_update on desk_bookings for update
  using (person_id = deskly_person_id(deskly_floor_org((select floor_id from desks d where d.id = desk_id)))
         or deskly_is_manager(deskly_floor_org((select floor_id from desks d where d.id = desk_id))));

create policy recurring_own on recurring_bookings for all
  using (person_id in (select person_id from memberships where user_id = auth.uid()))
  with check (person_id in (select person_id from memberships where user_id = auth.uid()));

create policy room_bookings_read on room_bookings for select
  using (deskly_floor_org((select floor_id from rooms r where r.id = room_id)) in (select deskly_org_ids()));
create policy room_bookings_own on room_bookings for insert
  with check (person_id = deskly_person_id(deskly_floor_org((select floor_id from rooms r where r.id = room_id))));
create policy room_bookings_own_update on room_bookings for update
  using (person_id = deskly_person_id(deskly_floor_org((select floor_id from rooms r where r.id = room_id)))
         or deskly_is_manager(deskly_floor_org((select floor_id from rooms r where r.id = room_id))));

-- Visitors: the host and the front desk only. Not the whole org (personal data).
create policy visitors_host on visitors for select using (host_person_id = deskly_person_id(org_id) or deskly_is_front_desk(org_id));
create policy visitors_invite on visitors for insert with check (host_person_id = deskly_person_id(org_id) or deskly_is_front_desk(org_id));
create policy visitors_update on visitors for update using (host_person_id = deskly_person_id(org_id) or deskly_is_front_desk(org_id));

create policy policies_read on policies for select using (org_id in (select deskly_org_ids()));
create policy policies_manage on policies for all using (deskly_is_manager(org_id)) with check (deskly_is_manager(org_id));
create policy daily_stats_read on daily_stats for select using (deskly_is_manager(deskly_office_org(office_id)));

-- Keys, webhooks and the audit log: admins only. The key hash is never readable from the client.
create policy api_keys_admin on api_keys for select using (deskly_role_in(org_id) in ('owner', 'admin'));
revoke select on api_keys from anon, authenticated;
grant select (id, org_id, name, prefix, created_by, created_at, last_used_at, revoked_at) on api_keys to authenticated;
create policy webhooks_admin on webhook_endpoints for all using (deskly_role_in(org_id) in ('owner', 'admin')) with check (deskly_role_in(org_id) in ('owner', 'admin'));
create policy deliveries_admin on webhook_deliveries for select using (deskly_role_in((select org_id from webhook_endpoints e where e.id = endpoint_id)) in ('owner', 'admin'));
create policy outbox_own on outbox for select using (to_person_id = deskly_person_id(org_id) or deskly_role_in(org_id) in ('owner', 'admin'));
create policy outbox_mark_read on outbox for update using (to_person_id = deskly_person_id(org_id));
create policy audit_admin on audit_log for select using (deskly_role_in(org_id) in ('owner', 'admin'));

-- ---------------------------------------------------------------- jobs (pg_cron calls these every 5 minutes)
-- Release desks nobody checked in to by the office cutoff, in IST.
create or replace function deskly_release_no_shows(at timestamptz default now()) returns int
  language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update desk_bookings b set status = 'no_show'
  from desks d join floors f on f.id = d.floor_id join offices o on o.id = f.office_id
  where b.desk_id = d.id and b.status = 'booked'
    and at >= ((b.day + o.checkin_cutoff + case when b.half = 'pm' then interval '4 hours' else interval '0' end) at time zone o.timezone);
  get diagnostics n = row_count;
  return n;
end $$;

-- Free rooms nobody checked in to within 10 minutes of the start.
create or replace function deskly_release_unused_rooms(at timestamptz default now()) returns int
  language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update room_bookings set status = 'released'
  where status = 'booked' and at >= starts_at + interval '10 minutes';
  get diagnostics n = row_count;
  return n;
end $$;

-- DPDP: strip visitor personal data after delete_after, keep the row for counts, and log it.
create or replace function deskly_purge_visitors(at timestamptz default now()) returns int
  language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with purged as (
    update visitors set name = 'Deleted visitor', email = null, phone = null, company = null, purpose = null,
      personal_data_deleted_at = at
    where personal_data_deleted_at is null and delete_after <= (at at time zone 'Asia/Kolkata')::date
    returning id, org_id, delete_after
  )
  insert into audit_log (org_id, actor, action, detail)
  select org_id, 'system', 'visitor.personal_data_deleted', 'visitor ' || id || ' (retention ended ' || delete_after || ')' from purged;
  get diagnostics n = row_count;
  return n;
end $$;

-- select cron.schedule('deskly-jobs', '*/5 * * * *', $$select deskly_release_no_shows(); select deskly_release_unused_rooms(); select deskly_purge_visitors();$$);
