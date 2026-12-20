-- RLS isolation test: one organisation cannot read another's rows.
-- Run in the Supabase SQL editor (or psql) after the migrations. Wrapped in a transaction and rolled back.
begin;

insert into users (id, name, email) values
  ('00000000-0000-0000-0000-00000000000a', 'Alice (Org A)', 'alice@a.example'),
  ('00000000-0000-0000-0000-00000000000b', 'Bob (Org B)',   'bob@b.example');
insert into organisations (id, name) values ('test_org_a', 'Org A'), ('test_org_b', 'Org B');
insert into memberships (org_id, user_id, role) values
  ('test_org_a', '00000000-0000-0000-0000-00000000000a', 'owner'),
  ('test_org_b', '00000000-0000-0000-0000-00000000000b', 'owner');
insert into entities (id, org_id, legal_name, type) values
  ('test_ent_a', 'test_org_a', 'A Pvt Ltd', 'pvt_ltd'),
  ('test_ent_b', 'test_org_b', 'B Pvt Ltd', 'pvt_ltd');

-- Act as Alice.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

do $$
declare n int;
begin
  select count(*) into n from entities where org_id = 'test_org_b';
  if n <> 0 then raise exception 'RLS FAIL: Alice can see % entities of Org B', n; end if;
  select count(*) into n from entities where org_id = 'test_org_a';
  if n <> 1 then raise exception 'RLS FAIL: Alice should see her own entity (saw %)', n; end if;
  select count(*) into n from organisations;
  if n <> 1 then raise exception 'RLS FAIL: Alice sees % organisations', n; end if;
  raise notice 'RLS OK: Org A cannot read Org B';
end $$;

rollback;
