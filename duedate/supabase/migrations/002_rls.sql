-- Row-level security: a signed-in user sees only rows of organisations they belong to.
-- The Next.js server uses the service-role key (bypasses RLS) and scopes every query by org_id
-- itself; RLS is the backstop for any direct client access (anon/authenticated keys).

create or replace function public.is_member(target_org text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.org_id = target_org and m.user_id = auth.uid()::text);
$$;

create or replace function public.has_role(target_org text, roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.org_id = target_org and m.user_id = auth.uid()::text and m.role = any(roles));
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'memberships','entities','locations','headcount_snapshots','entity_facts','org_rule_settings','org_settings',
    'obligations','obligation_files','obligation_comments','reminders','notifications','audit_log',
    'api_keys','webhook_endpoints','webhook_deliveries','ical_tokens'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_member_read', t);
    execute format('create policy %I on %I for select to authenticated using (public.is_member(org_id))', t || '_member_read', t);
  end loop;
end $$;

alter table organisations enable row level security;
drop policy if exists organisations_member_read on organisations;
create policy organisations_member_read on organisations for select to authenticated using (public.is_member(id));

alter table users enable row level security;
drop policy if exists users_self_or_colleague on users;
create policy users_self_or_colleague on users for select to authenticated using (
  id = auth.uid()::text or exists (
    select 1 from memberships a join memberships b on a.org_id = b.org_id
    where a.user_id = auth.uid()::text and b.user_id = users.id)
);

-- Browser writes are tightly restricted: only owners/admins/reviewers/CAs may verify/lock,
-- and preparers cannot self-verify or reassign org_id. Server actions use service_role for full workflow.
drop policy if exists obligations_write on obligations;
create policy obligations_write on obligations for update to authenticated
  using (public.has_role(org_id, array['owner','admin','reviewer','ca']) and not locked)
  with check (public.has_role(org_id, array['owner','admin','reviewer','ca']));

drop policy if exists comments_insert on obligation_comments;
create policy comments_insert on obligation_comments for insert to authenticated
  with check (public.has_role(org_id, array['owner','admin','preparer','reviewer','ca']) and user_id = auth.uid()::text);

drop policy if exists entities_admin_write on entities;
create policy entities_admin_write on entities for all to authenticated
  using (public.has_role(org_id, array['owner','admin'])) with check (public.has_role(org_id, array['owner','admin']));

drop policy if exists settings_admin_write on org_rule_settings;
create policy settings_admin_write on org_rule_settings for all to authenticated
  using (public.has_role(org_id, array['owner','admin'])) with check (public.has_role(org_id, array['owner','admin']));

-- api_keys: hashes only, and only admins may even read them.
drop policy if exists api_keys_member_read on api_keys;
create policy api_keys_admin_read on api_keys for select to authenticated using (public.has_role(org_id, array['owner','admin']));
drop policy if exists webhook_endpoints_member_read on webhook_endpoints;
create policy webhook_endpoints_admin_read on webhook_endpoints for select to authenticated using (public.has_role(org_id, array['owner','admin']));

-- Rule library: readable by any signed-in user; no write policy (super-admin uses the service role).
alter table rule_packs enable row level security;
alter table rules enable row level security;
alter table rule_extensions enable row level security;
drop policy if exists rule_packs_read on rule_packs;
create policy rule_packs_read on rule_packs for select to authenticated using (true);
drop policy if exists rules_read on rules;
create policy rules_read on rules for select to authenticated using (true);
drop policy if exists rule_extensions_read on rule_extensions;
create policy rule_extensions_read on rule_extensions for select to authenticated using (true);

alter table ca_clients enable row level security;
drop policy if exists ca_clients_read on ca_clients;
create policy ca_clients_read on ca_clients for select to authenticated using (public.is_member(ca_org_id) or public.is_member(client_org_id));

-- Private bucket for proof files. Downloads go through short-lived signed URLs (10 minutes).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proofs', 'proofs', false, 10485760, array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

drop policy if exists proofs_member_read on storage.objects;
create policy proofs_member_read on storage.objects for select to authenticated
  using (bucket_id = 'proofs' and public.is_member(split_part(name, '/', 1)));
