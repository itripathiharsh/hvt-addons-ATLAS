-- Hirewise · row level security
-- The Next.js server talks to Postgres with the service role (bypasses RLS) and scopes every
-- query by organisation itself. These policies are the safety net for anon/authenticated access.

-- Helpers ------------------------------------------------------------------
create or replace function hw_person_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from people where auth_user_id = auth.uid() and active
$$;

create or replace function hw_role(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select m.role from memberships m where m.org_id = p_org and m.person_id = hw_person_id()
$$;

create or replace function hw_is_member(p_org uuid) returns boolean
language sql stable as $$ select hw_role(p_org) is not null $$;

create or replace function hw_is_admin(p_org uuid) returns boolean
language sql stable as $$ select hw_role(p_org) in ('owner', 'admin') $$;

create or replace function hw_can_hire(p_org uuid) returns boolean
language sql stable as $$ select hw_role(p_org) in ('owner', 'admin', 'recruiter') $$;

-- Enable RLS everywhere ------------------------------------------------------
alter table organisations enable row level security;
alter table people enable row level security;
alter table memberships enable row level security;
alter table jobs enable row level security;
alter table screening_questions enable row level security;
alter table applicants enable row level security;
alter table referral_links enable row level security;
alter table referrals enable row level security;
alter table bonus_rules enable row level security;
alter table page_views enable row level security;
alter table api_keys enable row level security;
alter table webhook_endpoints enable row level security;
alter table webhook_deliveries enable row level security;
alter table audit_log enable row level security;
alter table outbox_emails enable row level security;

-- Public careers site: anyone may read organisations and published jobs ----------------
create policy org_public_read on organisations for select using (true);
create policy org_admin_write on organisations for update using (hw_is_admin(id)) with check (hw_is_admin(id));

create policy jobs_public_read on jobs for select using (status in ('published', 'paused', 'closed') or hw_is_member(org_id));
create policy jobs_write on jobs for all using (hw_can_hire(org_id)) with check (hw_can_hire(org_id));

create policy questions_public_read on screening_questions for select
  using (exists (select 1 from jobs j where j.id = job_id and (j.status = 'published' or hw_is_member(j.org_id))));
create policy questions_write on screening_questions for all using (hw_can_hire(org_id)) with check (hw_can_hire(org_id));

-- People and memberships: members see colleagues; admins manage ---------------------
create policy people_read on people for select
  using (id = hw_person_id() or exists (select 1 from memberships m where m.person_id = people.id and hw_is_member(m.org_id)));
create policy memberships_read on memberships for select using (hw_is_member(org_id));
create policy memberships_admin on memberships for all using (hw_is_admin(org_id)) with check (hw_is_admin(org_id));

-- Applicants: never public. Owners/admins/recruiters see all; hiring managers see their jobs only.
-- Applications are inserted by the server (service role) after spam checks, so no insert policy.
create policy applicants_read on applicants for select using (
  hw_can_hire(org_id)
  or (hw_role(org_id) = 'hiring_manager' and exists (select 1 from jobs j where j.id = job_id and j.hiring_manager_id = hw_person_id()))
);
create policy applicants_update on applicants for update using (
  hw_can_hire(org_id)
  or (hw_role(org_id) = 'hiring_manager' and exists (select 1 from jobs j where j.id = job_id and j.hiring_manager_id = hw_person_id()))
);
create policy applicants_delete on applicants for delete using (hw_is_admin(org_id));

-- Referral links: own links; admins all ------------------------------------------
create policy referral_links_read on referral_links for select using (person_id = hw_person_id() or hw_is_admin(org_id));

-- Referrals: referrers see their own (status only is shown in the app); hiring staff see all.
create policy referrals_read on referrals for select using (referrer_id = hw_person_id() or hw_can_hire(org_id));
create policy referrals_admin on referrals for update using (hw_is_admin(org_id)) with check (hw_is_admin(org_id));

create policy bonus_rules_read on bonus_rules for select using (hw_is_member(org_id));
create policy bonus_rules_admin on bonus_rules for all using (hw_is_admin(org_id)) with check (hw_is_admin(org_id));

create policy page_views_read on page_views for select using (hw_can_hire(org_id) or hw_role(org_id) = 'hiring_manager');

-- Secrets and logs: admins only. api_keys exposes only the hash.
create policy api_keys_admin on api_keys for select using (hw_is_admin(org_id));
create policy webhooks_admin on webhook_endpoints for all using (hw_is_admin(org_id)) with check (hw_is_admin(org_id));
create policy deliveries_admin on webhook_deliveries for select using (hw_is_admin(org_id));
create policy audit_admin on audit_log for select using (hw_is_admin(org_id));
create policy outbox_admin on outbox_emails for select using (hw_is_admin(org_id));

-- Private storage bucket for resumes. No public policy: files are reached only through the
-- server (service role) and short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880,
        array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false;
