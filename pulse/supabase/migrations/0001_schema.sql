-- Pulse by HVT · schema
-- Anonymity is enforced by the shape of the data:
--   participation  knows WHO was asked and WHETHER they answered, never WHAT.
--   responses      know WHAT was said, with coarse attributes only. No user id, no person id,
--                  no email, no token, no participation id. submitted_on is a DATE (rounded to the day).

create extension if not exists pgcrypto;

create table organisations (
  id                     text primary key default gen_random_uuid()::text,
  name                   text not null,
  threshold              int  not null default 5 check (threshold >= 3),
  protect_by_subtraction boolean not null default true,
  languages              text[] not null default '{en}',
  reminder_days          int[]  not null default '{2,4}',
  retention_years        numeric not null default 3,
  created_at             timestamptz not null default now()
);

create table memberships (
  id         text primary key default gen_random_uuid()::text,
  org_id     text not null references organisations(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete cascade,  -- the signed-in admin/manager, never on responses
  role       text not null check (role in ('owner','admin','leadership','manager','employee')),
  name       text not null,
  email      text not null,
  title      text not null default '',
  person_id  text,
  unique (org_id, email)
);

-- Roster only. Never joined to responses.
create table people (
  id                text primary key default gen_random_uuid()::text,
  org_id            text not null references organisations(id) on delete cascade,
  external_ref      text,               -- Atlas profile id
  email             text not null,
  name              text not null,
  department        text not null default 'Unassigned',
  location          text not null default 'Unassigned',
  manager_person_id text references people(id) on delete set null,
  joined_on         date not null default current_date,
  active            boolean not null default true,
  last_working_date date,
  unique (org_id, external_ref)
);
alter table memberships add constraint memberships_person_fk foreign key (person_id) references people(id) on delete set null;

create table questions (
  id         text primary key default gen_random_uuid()::text,
  org_id     text references organisations(id) on delete cascade,   -- null = library
  theme      text not null,
  kind       text not null check (kind in ('scale5','nps','single','multi','text')),
  text       jsonb not null,           -- { "en": "...", "hi": "..." }
  options    jsonb,                    -- [{ "en": "...", "hi": "..." }]
  is_library boolean not null default false
);

create table surveys (
  id                   text primary key default gen_random_uuid()::text,
  org_id               text not null references organisations(id) on delete cascade,
  kind                 text not null check (kind in ('pulse','enps','onboarding','exit','custom')),
  title                text not null,
  anonymous            boolean not null default true,
  schedule             jsonb not null default '{"cadence":"once","durationDays":14}',
  opens_at             date not null,
  closes_at            date,
  status               text not null default 'draft' check (status in ('draft','scheduled','open','closed')),
  period               text not null,           -- YYYY-MM
  audience_departments text[] not null default '{}',
  created_by           text,
  created_at           timestamptz not null default now(),
  next_survey_id       text references surveys(id) on delete set null
);
create index surveys_org_period on surveys (org_id, period);

create table survey_questions (
  id          text primary key default gen_random_uuid()::text,
  survey_id   text not null references surveys(id) on delete cascade,
  question_id text not null references questions(id),
  position    int not null
);

-- WHO was asked, and WHETHER they answered. Never WHAT.
create table participation (
  id            text primary key default gen_random_uuid()::text,
  survey_id     text not null references surveys(id) on delete cascade,
  person_id     text not null references people(id) on delete cascade,
  tokens        jsonb not null default '[]',   -- [{ hash: sha256(token), channel, createdAt }], raw tokens are never stored
  scheduled_for date,
  sent_at       timestamptz,
  reminded_at   timestamptz[] not null default '{}',
  responded     boolean not null default false,
  responded_on  date,                          -- rounded to the day, like responses.submitted_on
  unique (survey_id, person_id)
);
create index participation_tokens on participation using gin (tokens jsonb_path_ops);

-- WHAT was said. Deliberately no person, user, email, token or participation column.
create table responses (
  id           text primary key default gen_random_uuid()::text,
  survey_id    text not null references surveys(id) on delete cascade,
  submitted_on date not null,
  department   text not null,
  location     text not null,
  tenure_band  text not null check (tenure_band in ('<6m','6-12m','1-3y','3y+')),
  manager_key  text                            -- HMAC of the manager's id; only used for >= threshold team rollups
);
create index responses_survey on responses (survey_id);

create table answers (
  id           text primary key default gen_random_uuid()::text,
  response_id  text not null references responses(id) on delete cascade,
  question_id  text not null references questions(id),
  value_num    numeric,
  value_choice text[],
  value_text   text
);
create index answers_response on answers (response_id);

-- Precomputed rollups. Only rows with n >= threshold are ever written.
create table rollups (
  survey_id   text not null references surveys(id) on delete cascade,
  period      text not null,
  group_type  text not null,
  group_value text,
  theme       text not null,
  score       numeric,
  enps        numeric,
  n           int not null,
  primary key (survey_id, group_type, group_value, theme)
);

create table actions (
  id           text primary key default gen_random_uuid()::text,
  org_id       text not null references organisations(id) on delete cascade,
  title        text not null,
  theme        text,
  group_type   text not null default 'company',
  group_value  text,
  owner_name   text not null default '',
  due_on       date,
  status       text not null default 'open' check (status in ('open','in_progress','done')),
  published    boolean not null default false,
  body         text not null default '',
  published_at timestamptz,
  created_at   timestamptz not null default now()
);

create table api_keys (
  id           text primary key default gen_random_uuid()::text,
  org_id       text not null references organisations(id) on delete cascade,
  name         text not null,
  prefix       text not null,       -- 'pu_live_ab12', for display
  hash         text not null unique, -- sha256 of the full key; the key itself is shown once and never stored
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);

-- Emails waiting to go out (local demo shows these on the Outbox page).
create table outbox (
  id         text primary key default gen_random_uuid()::text,
  org_id     text not null references organisations(id) on delete cascade,
  "to"       text not null,
  to_name    text not null,
  subject    text not null,
  body       text not null,
  link       text not null,
  kind       text not null,
  survey_id  text references surveys(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table webhook_endpoints (
  id         text primary key default gen_random_uuid()::text,
  org_id     text not null references organisations(id) on delete cascade,
  url        text not null,
  secret     text not null,
  events     text[] not null default '{survey.opened,survey.closed,score.dropped}',
  created_at timestamptz not null default now()
);

create table webhook_deliveries (
  id          text primary key default gen_random_uuid()::text,
  endpoint_id text not null references webhook_endpoints(id) on delete cascade,
  event       text not null,
  payload     jsonb not null,
  status      int,
  created_at  timestamptz not null default now()
);

create table audit_log (
  id     text primary key default gen_random_uuid()::text,
  org_id text not null references organisations(id) on delete cascade,
  actor  text not null,
  action text not null,
  detail text not null default '',
  at     timestamptz not null default now()
);
