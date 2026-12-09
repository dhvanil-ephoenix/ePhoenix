-- pgTAP checks for the core migration. Run with `pnpm db:test`.
-- Self-contained: creates its own users inside the transaction and rolls
-- everything back, so it passes with or without seed.sql.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(19);

-- ── Fixtures (as the table owner) ────────────────────────────────────────
insert into auth.users (id, email, aud, role) values
  ('10000000-0000-4000-8000-000000000001', 'test-owner@local.test', 'authenticated', 'authenticated'),
  ('10000000-0000-4000-8000-000000000002', 'test-editor@local.test', 'authenticated', 'authenticated'),
  ('10000000-0000-4000-8000-000000000003', 'test-nonadmin@local.test', 'authenticated', 'authenticated');

insert into public.admins (user_id, role) values
  ('10000000-0000-4000-8000-000000000001', 'owner'),
  ('10000000-0000-4000-8000-000000000002', 'editor');

insert into public.site_settings (id, name) values (1, 'ePhoenix Solutions')
on conflict (id) do nothing;

select throws_ok(
  $$insert into public.site_settings (id, name) values (2, 'Second row')$$,
  '23514',
  null,
  'site_settings holds a single row (id = 1)'
);

select throws_ok(
  $$insert into public.admins (user_id, role) values ('10000000-0000-4000-8000-000000000003', 'viewer')$$,
  '23514',
  null,
  'admins.role is owner or editor'
);

-- ── anon ─────────────────────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select is(
  (select count(*)::int from public.site_settings),
  1,
  'anon reads site_settings'
);

select throws_ok(
  $$insert into public.site_settings (id, name) values (1, 'x')$$,
  '42501', null, 'anon cannot insert site_settings'
);
select throws_ok(
  $$update public.site_settings set name = 'x'$$,
  '42501', null, 'anon cannot update site_settings'
);
select throws_ok(
  $$delete from public.site_settings$$,
  '42501', null, 'anon cannot delete site_settings'
);
select throws_ok(
  $$select count(*) from public.admins$$,
  '42501', null, 'anon cannot read admins'
);
select is(public.is_admin(), false, 'is_admin() is false for anon');

-- ── signed in, not an admin ──────────────────────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "10000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);

select is(
  (select count(*)::int from public.site_settings),
  1,
  'authenticated reads site_settings'
);
select throws_ok(
  $$insert into public.site_settings (id, name) values (1, 'x')$$,
  '42501', null, 'authenticated cannot insert site_settings'
);
select throws_ok(
  $$update public.site_settings set name = 'x'$$,
  '42501', null, 'authenticated cannot update site_settings'
);
select throws_ok(
  $$delete from public.site_settings$$,
  '42501', null, 'authenticated cannot delete site_settings'
);
select is(
  (select count(*)::int from public.admins),
  0,
  'a non-admin sees no admin rows'
);
select throws_ok(
  $$insert into public.admins (user_id, role) values ('10000000-0000-4000-8000-000000000003', 'owner')$$,
  '42501', null, 'a non-admin cannot make themselves an admin'
);
select is(public.is_admin(), false, 'is_admin() is false for the non-admin');

-- ── signed in as an admin ────────────────────────────────────────────────
select set_config('request.jwt.claims',
  '{"sub": "10000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);

select is(public.is_admin(), true, 'is_admin() is true for the admin');
select is(
  (select array_agg(user_id::text) from public.admins),
  array['10000000-0000-4000-8000-000000000001'],
  'an admin sees only their own admins row'
);
select throws_ok(
  $$update public.site_settings set name = 'x'$$,
  '42501', null, 'an admin cannot write site_settings through the Data API either'
);
select throws_ok(
  $$update public.admins set role = 'owner' where user_id = '10000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'an admin cannot change roles through the Data API'
);

select * from finish();
rollback;
