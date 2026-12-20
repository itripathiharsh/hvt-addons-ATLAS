-- Pulse by HVT · row level security
-- The browser (anon / authenticated roles) can NEVER read raw responses or answers.
-- The Next.js server reads them with the service role and applies the threshold in src/lib/results.ts,
-- and pulse_rollup() below offers the same thresholded numbers to signed-in members.

alter table organisations      enable row level security;
alter table memberships        enable row level security;
alter table people             enable row level security;
alter table questions          enable row level security;
alter table surveys            enable row level security;
alter table survey_questions   enable row level security;
alter table participation      enable row level security;
alter table responses          enable row level security;
alter table answers            enable row level security;
alter table rollups            enable row level security;
alter table actions            enable row level security;
alter table api_keys           enable row level security;
alter table outbox             enable row level security;
alter table webhook_endpoints  enable row level security;
alter table webhook_deliveries enable row level security;
alter table audit_log          enable row level security;

-- Belt and braces: no grants at all on the raw tables to browser roles.
revoke all on responses     from anon, authenticated;
revoke all on answers       from anon, authenticated;
revoke all on participation from anon, authenticated;
revoke all on api_keys      from anon, authenticated;
revoke all on outbox        from anon, authenticated;

create or replace function pulse_member_role(p_org text) returns text
language sql stable security definer set search_path = public as $$
  select role from memberships where org_id = p_org and user_id = auth.uid() limit 1
$$;

create policy org_read on organisations for select to authenticated
  using (pulse_member_role(id) is not null);

create policy membership_self on memberships for select to authenticated
  using (user_id = auth.uid());

create policy people_admin on people for select to authenticated
  using (pulse_member_role(org_id) in ('owner','admin'));

create policy questions_read on questions for select to authenticated
  using (org_id is null or pulse_member_role(org_id) is not null);

create policy surveys_read on surveys for select to authenticated
  using (pulse_member_role(org_id) is not null);

create policy surveys_write on surveys for all to authenticated
  using (pulse_member_role(org_id) in ('owner','admin'))
  with check (pulse_member_role(org_id) in ('owner','admin'));

create policy survey_questions_read on survey_questions for select to authenticated
  using (exists (select 1 from surveys s where s.id = survey_id and pulse_member_role(s.org_id) is not null));

-- Rollups only ever hold rows with n >= threshold; leadership and admins can read them.
create policy rollups_read on rollups for select to authenticated
  using (exists (
    select 1 from surveys s join organisations o on o.id = s.org_id
    where s.id = survey_id and n >= greatest(o.threshold, 3)
      and pulse_member_role(s.org_id) in ('owner','admin','leadership')
  ));

create policy actions_read on actions for select to authenticated
  using (
    pulse_member_role(org_id) in ('owner','admin','leadership','manager')
    or (published and pulse_member_role(org_id) = 'employee')
  );

create policy actions_write on actions for all to authenticated
  using (pulse_member_role(org_id) in ('owner','admin'))
  with check (pulse_member_role(org_id) in ('owner','admin'));

create policy audit_read on audit_log for select to authenticated
  using (pulse_member_role(org_id) in ('owner','admin'));

-- No policies exist for responses, answers, participation, api_keys or outbox: RLS denies every row.
