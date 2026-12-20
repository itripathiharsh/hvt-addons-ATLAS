-- Duedate schema (spec §6). Dates that are deadlines are DATE (IST calendar dates),
-- never timestamps. Every tenant table carries org_id and is protected by RLS (002_rls.sql).
-- IDs are text so the local demo's ids ('org_kaveri', uuids) load unchanged.

create extension if not exists pgcrypto;

-- People. In production `id` = auth.users.id (as text).
create table if not exists users (
  id          text primary key,
  name        text not null,
  email       text not null unique,
  title       text,
  created_at  timestamptz not null default now()
);

create table if not exists organisations (
  id          text primary key default gen_random_uuid()::text,
  name        text not null,
  plan        text not null default 'free',
  created_at  timestamptz not null default now()
);

create table if not exists memberships (
  id          text primary key default gen_random_uuid()::text,
  org_id      text not null references organisations(id) on delete cascade,
  user_id     text not null references users(id) on delete cascade,
  role        text not null check (role in ('owner','admin','preparer','reviewer','ca','viewer')),
  created_at  timestamptz not null default now(),
  unique (org_id, user_id)
);

create table if not exists entities (
  id          text primary key default gen_random_uuid()::text,
  org_id      text not null references organisations(id) on delete cascade,
  legal_name  text not null,
  type        text not null check (type in ('pvt_ltd','llp','partnership','proprietor','other')),
  pan         text, tan text, gstin text[] not null default '{}', pf_code text, esi_code text, cin text,
  created_at  timestamptz not null default now()
);

create table if not exists locations (
  id                   text primary key default gen_random_uuid()::text,
  org_id               text not null references organisations(id) on delete cascade,
  entity_id            text not null references entities(id) on delete cascade,
  state_code           text not null check (state_code ~ '^[A-Z]{2}$'),
  city                 text not null default '',
  is_registered_office boolean not null default false
);

create table if not exists headcount_snapshots (
  id            text primary key default gen_random_uuid()::text,
  org_id        text not null references organisations(id) on delete cascade,
  entity_id     text not null references entities(id) on delete cascade,
  state_code    text not null,
  as_of         date not null,
  total         integer not null check (total >= 0),
  esi_eligible  integer not null default 0 check (esi_eligible >= 0),
  source        text not null check (source in ('manual','atlas')),
  created_at    timestamptz not null default now()
);
create index if not exists headcount_entity_idx on headcount_snapshots (entity_id, state_code, as_of desc);

-- Wizard answers that aren't headcount (one row per entity).
create table if not exists entity_facts (
  id                      text primary key default gen_random_uuid()::text,
  org_id                  text not null references organisations(id) on delete cascade,
  entity_id               text not null unique references entities(id) on delete cascade,
  has_tan                 boolean not null default false,
  deducts_tds_salary      boolean not null default false,
  deducts_tds_non_salary  boolean not null default false,
  expects_tax_liability   boolean not null default false,
  gst_registered          boolean not null default false,
  pf_registered           boolean not null default false,
  bonus_act_covered       boolean not null default false,
  payroll                 jsonb,
  updated_at              timestamptz not null default now()
);

-- Global rule library (not tenant data). Read by everyone signed in; written by HVT super-admins only.
create table if not exists rule_packs (
  id    text primary key,
  key   text not null unique check (key in ('payroll_labour','direct_tax','gst','roc')),
  name  text not null
);

create table if not exists rules (
  id            text primary key default gen_random_uuid()::text,
  pack_id       text not null references rule_packs(id),
  key           text not null,
  version       integer not null default 1,
  title         text not null,
  authority     text not null,
  category      text not null check (category in ('pf','esi','tds','pt','lwf','tax_return','renewal','other')),
  state_code    text,                                  -- null = national
  frequency     text not null check (frequency in ('monthly','quarterly','half_yearly','annual','event')),
  due_rule      jsonb not null,
  applies_when  jsonb not null default '{}'::jsonb,
  form_name     text not null default '',
  portal_url    text not null default '',
  penalty       jsonb,
  notes         text not null default '',
  source_url    text not null,
  verified_on   date,                                  -- null until a person checks the source
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (key, version)
);

create table if not exists rule_extensions (
  id            text primary key default gen_random_uuid()::text,
  rule_key      text not null,
  period_label  text not null,
  original_due  date not null,
  new_due       date not null,
  circular_url  text not null,
  note          text not null default '',
  created_by    text references users(id),
  created_at    timestamptz not null default now()
);

create table if not exists org_rule_settings (
  id                   text primary key default gen_random_uuid()::text,
  org_id               text not null references organisations(id) on delete cascade,
  rule_key             text not null,
  enabled              boolean,           -- null = follow applicability
  reason               text,
  default_owner_id     text references users(id),
  default_reviewer_id  text references users(id),
  unique (org_id, rule_key)
);

create table if not exists org_settings (
  id                text primary key default gen_random_uuid()::text,
  org_id            text not null unique references organisations(id) on delete cascade,
  reminder_offsets  integer[] not null default '{7,3,1,0}',
  digest_enabled    boolean not null default true,
  created_at        timestamptz not null default now()
);

create table if not exists obligations (
  id                 text primary key default gen_random_uuid()::text,
  org_id             text not null references organisations(id) on delete cascade,
  entity_id          text not null references entities(id) on delete cascade,
  rule_key           text not null,
  rule_version       integer not null,
  period_label       text not null,          -- '2026-11' | '2026-Q3' | '2026-H2' | 'FY2026-27'
  period_start       date not null,
  period_end         date not null,
  due_date           date not null,
  original_due_date  date,                   -- set when an extension moved it
  status             text not null default 'upcoming'
                     check (status in ('upcoming','in_progress','filed','late_filed','verified','not_applicable','skipped')),
  status_reason      text,
  owner_id           text references users(id),
  reviewer_id        text references users(id),
  filed_on           date,
  filed_by           text,                   -- user id, or 'api:<key id>'
  reference_no       text,
  amount_paid        numeric(14,2),
  delay_days         integer,
  verified_by        text references users(id),
  verified_on        date,
  locked             boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (org_id, entity_id, rule_key, period_label),
  foreign key (rule_key, rule_version) references rules (key, version)
);
create index if not exists obligations_due_idx on obligations (org_id, due_date);

create table if not exists obligation_files (
  id             text primary key default gen_random_uuid()::text,
  org_id         text not null references organisations(id) on delete cascade,
  obligation_id  text not null references obligations(id) on delete cascade,
  storage_path   text not null,             -- org/entity/FY/category/period/file in the private 'proofs' bucket
  file_name      text not null,
  mime           text not null,
  size           integer not null check (size <= 10485760),
  uploaded_by    text not null,
  created_at     timestamptz not null default now()
);

create table if not exists obligation_comments (
  id             text primary key default gen_random_uuid()::text,
  org_id         text not null references organisations(id) on delete cascade,
  obligation_id  text not null references obligations(id) on delete cascade,
  user_id        text not null references users(id),
  body           text not null,
  created_at     timestamptz not null default now()
);

create table if not exists reminders (
  id             text primary key default gen_random_uuid()::text,
  org_id         text not null references organisations(id) on delete cascade,
  obligation_id  text not null references obligations(id) on delete cascade,
  kind           text not null check (kind in ('t7','t3','t1','due','overdue')),
  send_on        date not null,
  sent_at        timestamptz,
  channel        text not null default 'email'
);
create index if not exists reminders_send_idx on reminders (send_on) where sent_at is null;

create table if not exists notifications (
  id             text primary key default gen_random_uuid()::text,
  org_id         text not null references organisations(id) on delete cascade,
  user_id        text not null references users(id) on delete cascade,
  obligation_id  text references obligations(id) on delete set null,
  kind           text not null,
  title          text not null,
  body           text not null default '',
  read_at        timestamptz,
  emailed        boolean not null default false,
  created_at     timestamptz not null default now()
);

create table if not exists audit_log (
  id           text primary key default gen_random_uuid()::text,
  org_id       text not null references organisations(id) on delete cascade,
  actor_id     text,
  actor_label  text not null,
  entity_type  text not null,
  entity_id    text not null,
  action       text not null,
  before       jsonb,
  after        jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists audit_entity_idx on audit_log (org_id, entity_id, created_at desc);

-- The audit log is append-only: block UPDATE and DELETE for everyone, service role included.
create or replace function audit_log_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end $$;
drop trigger if exists audit_log_no_update on audit_log;
create trigger audit_log_no_update before update or delete on audit_log
  for each row execute function audit_log_append_only();

create table if not exists api_keys (
  id            text primary key default gen_random_uuid()::text,
  org_id        text not null references organisations(id) on delete cascade,
  name          text not null,
  key_hash      text not null unique,          -- sha256 hex of the full key; the key itself is never stored
  prefix        text not null default 'dd_live_',
  last4         text not null,
  created_by    text references users(id),
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);

create table if not exists webhook_endpoints (
  id          text primary key default gen_random_uuid()::text,
  org_id      text not null references organisations(id) on delete cascade,
  url         text not null,
  secret      text not null,                  -- per endpoint
  events      text[] not null,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists webhook_deliveries (
  id            text primary key default gen_random_uuid()::text,
  org_id        text not null references organisations(id) on delete cascade,
  endpoint_id   text not null references webhook_endpoints(id) on delete cascade,
  event         text not null,
  payload       jsonb not null,
  status_code   integer,
  attempt       integer not null,
  error         text,
  delivered_at  timestamptz,
  created_at    timestamptz not null default now()
);

create table if not exists ical_tokens (
  id          text primary key default gen_random_uuid()::text,
  org_id      text not null references organisations(id) on delete cascade,
  user_id     text references users(id) on delete cascade,
  token       text not null unique,
  created_at  timestamptz not null default now()
);

create table if not exists ca_clients (
  ca_org_id      text not null references organisations(id) on delete cascade,
  client_org_id  text not null references organisations(id) on delete cascade,
  invited_by     text references users(id),
  accepted_at    timestamptz,
  primary key (ca_org_id, client_org_id)
);
