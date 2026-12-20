-- Hirewise · core schema
-- Matches src/lib/types.ts. The app's server uses the service role; RLS below protects
-- any direct access with the anon/authenticated keys (e.g. a future client-side dashboard).

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------------------------------------------------------------------------
-- Organisations, people, memberships
-- ---------------------------------------------------------------------------
create table organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  logo_url text,
  brand_color text not null default '#6E56CF' check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  theme text not null default 'light' check (theme in ('light', 'dark')),
  tagline text not null default '',
  about text not null default '',
  perks jsonb not null default '[]',
  locations text[] not null default '{}',
  life_at text not null default '',
  custom_domain text unique,
  leaderboard_enabled boolean not null default true,
  retention_months int not null default 12 check (retention_months between 1 and 60),
  referral_window_days int not null default 90 check (referral_window_days between 1 and 365),
  created_at timestamptz not null default now()
);

-- People are synced from Atlas (PUT /api/v1/employees/:email) or invited. auth_user_id links Supabase Auth.
create table people (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  name text not null,
  department text,
  level text,
  active boolean not null default true,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'recruiter', 'hiring_manager', 'employee')),
  created_at timestamptz not null default now(),
  unique (org_id, person_id)
);
create index memberships_person_idx on memberships(person_id);

-- ---------------------------------------------------------------------------
-- Jobs and screening questions
-- ---------------------------------------------------------------------------
create table jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  external_ref text,                         -- Atlas job_openings.id
  slug text not null,
  title text not null,
  department text not null default 'General',
  level text,
  locations text[] not null default '{}',
  remote boolean not null default false,
  employment_type text not null default 'full_time' check (employment_type in ('full_time', 'part_time', 'intern', 'contract')),
  experience_min numeric,
  experience_max numeric,
  salary_min_lpa numeric(6, 2),              -- stored as LPA numbers, formatted en-IN
  salary_max_lpa numeric(6, 2),
  show_salary boolean not null default true,
  description_html text not null default '',
  skills text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'published', 'paused', 'closed')),
  published_at timestamptz,
  valid_through timestamptz,
  hiring_manager_id uuid references people(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, slug),
  unique (org_id, external_ref)
);
create index jobs_org_status_idx on jobs(org_id, status);

create table screening_questions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  kind text not null check (kind in ('text', 'yes_no', 'choice', 'number', 'ctc', 'notice_days')),
  label text not null,
  options text[] not null default '{}',
  required boolean not null default false,
  knockout jsonb,                            -- { op: 'gt'|'lt'|'eq', value, flag }
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index screening_questions_job_idx on screening_questions(job_id);

-- ---------------------------------------------------------------------------
-- Referrals (links, referrals, bonus rules)
-- ---------------------------------------------------------------------------
create table referral_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  job_id uuid references jobs(id) on delete cascade,   -- null = general link; job links are /r/<code>/<job-slug>
  code text not null,
  clicks int not null default 0,
  created_at timestamptz not null default now(),
  unique (org_id, code)
);
create unique index referral_links_general_idx on referral_links(org_id, person_id) where job_id is null;

create table referrals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  job_id uuid references jobs(id) on delete set null,
  referrer_id uuid not null references people(id) on delete cascade,
  link_id uuid references referral_links(id) on delete set null,
  candidate_email citext not null,
  candidate_name text not null,
  applicant_id uuid,                          -- FK added after applicants
  note text,
  resume_path text,
  status text not null default 'submitted'
    check (status in ('submitted', 'in_process', 'hired', 'bonus_pending', 'bonus_paid', 'not_selected', 'expired')),
  credited_until date not null,               -- created_at + referral_window_days (first touch wins)
  bonus_amount numeric(12, 2),
  hired_on date,
  bonus_payable_on date,
  bonus_due_notified_at timestamptz,
  paid_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index referrals_org_email_idx on referrals(org_id, candidate_email);
create index referrals_referrer_idx on referrals(referrer_id);

create table bonus_rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  department text,
  level text,
  amount_inr numeric(12, 2) not null check (amount_inr >= 0),
  probation_days int not null default 90 check (probation_days >= 0),
  cap_per_employee numeric(12, 2),            -- ₹ per financial year (Apr–Mar); null = no cap
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Applicants
-- ---------------------------------------------------------------------------
create table applicants (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  name text not null,
  email citext not null,
  phone text not null,
  city text not null,
  links jsonb not null default '{}',
  resume_path text,                           -- private bucket "resumes"; never a public URL
  resume_name text,
  resume_mime text,
  answers jsonb not null default '{}',
  notice_days int,
  current_ctc_lpa numeric(6, 2),
  expected_ctc_lpa numeric(6, 2),
  source text not null default 'direct' check (source in ('direct', 'referral', 'google_jobs', 'linkedin', 'campus', 'other')),
  source_detail text,
  referral_id uuid references referrals(id) on delete set null,
  status text not null default 'received' check (status in ('received', 'in_review', 'shortlisted', 'rejected', 'hired', 'withdrawn')),
  flags text[] not null default '{}',
  external_ref text,                          -- Atlas candidates.id
  status_token text not null unique,          -- public status page link
  consent_at timestamptz not null,
  retain_until date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Duplicate detection: one application per email per job (email is citext, so case-insensitive).
create unique index applicants_job_email_uidx on applicants(job_id, email) where status <> 'withdrawn';
create index applicants_org_created_idx on applicants(org_id, created_at desc);
create index applicants_retain_idx on applicants(retain_until);

alter table referrals add constraint referrals_applicant_fk foreign key (applicant_id) references applicants(id) on delete set null;

-- ---------------------------------------------------------------------------
-- Analytics (daily rollup, no personal data)
-- ---------------------------------------------------------------------------
create table page_views (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  job_id uuid references jobs(id) on delete cascade,
  source text not null default 'direct',
  day date not null,
  views int not null default 0,
  apply_starts int not null default 0,
  created_at timestamptz not null default now()
);
create unique index page_views_rollup_uidx on page_views(org_id, coalesce(job_id, '00000000-0000-0000-0000-000000000000'::uuid), source, day);

-- ---------------------------------------------------------------------------
-- API keys, webhooks, audit, outbox
-- ---------------------------------------------------------------------------
create table api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  name text not null,
  prefix text not null,                       -- 'hw_live_XXXX' for display
  last4 text not null,
  key_hash text not null unique,              -- sha256(key); the key itself is shown once
  created_by uuid references people(id) on delete set null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  url text not null,
  secret text not null,                       -- whsec_…, used for X-Hirewise-Signature
  events text[] not null default '{applicant.created,referral.created,referral.bonus_due,job.closed}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  endpoint_id uuid not null references webhook_endpoints(id) on delete cascade,
  event text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'success', 'failed')),
  attempts int not null default 0,
  response_code int,
  last_error text,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create index webhook_deliveries_org_idx on webhook_deliveries(org_id, created_at desc);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  actor text not null,
  action text not null,
  target text,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_log_org_idx on audit_log(org_id, created_at desc);

create table outbox_emails (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organisations(id) on delete cascade,
  to_email text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- updated_at triggers
create or replace function hw_touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger jobs_touch before update on jobs for each row execute function hw_touch_updated_at();
create trigger applicants_touch before update on applicants for each row execute function hw_touch_updated_at();
create trigger referrals_touch before update on referrals for each row execute function hw_touch_updated_at();
