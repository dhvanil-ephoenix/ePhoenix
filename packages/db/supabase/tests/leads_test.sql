-- pgTAP checks for 20261115100000_leads.sql. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select no_plan();

select vault.create_secret('t-lead-secret', 'lead_submit_secret')
 where not exists (select 1 from vault.secrets where name = 'lead_submit_secret');
select vault.update_secret((select id from vault.secrets where name = 'lead_submit_secret'), 't-lead-secret');
insert into auth.users (id, email, aud, role) values
  ('50000000-0000-4000-8000-000000000001', 'lead-admin@local.test', 'authenticated', 'authenticated'),
  ('50000000-0000-4000-8000-000000000002', 'lead-user@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('50000000-0000-4000-8000-000000000001', 'editor');

create temp table v (k text primary key, j jsonb) on commit drop;
insert into v values ('ok', '{"fullName": "Asha Rao", "email": "Pgtap-Lead@Example.com", "phoneNumber": "+91 99999 00000",
  "companyName": "Acme", "projectDetails": "We need an MVP.", "agreeToMarketing": true,
  "sourcePath": "/services/mvp-development-services", "utm": {"source": "google", "evil": "x"}}');
grant select on v to anon, authenticated;

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select throws_ok($$select public.submit_lead((select j from v where k = 'ok'), repeat('a', 64), 'wrong')$$,
  '42501', null, 'a wrong submit secret is refused');
select lives_ok($$select public.submit_lead((select j from v where k = 'ok'), repeat('a', 64), 't-lead-secret')$$,
  'a valid lead is accepted');
select throws_ok($$select public.submit_lead((select j from v where k = 'ok') || '{"email": "nope"}', repeat('b', 64), 't-lead-secret')$$,
  'P0422', null, 'an invalid email is refused');
select throws_ok($$select public.submit_lead((select j from v where k = 'ok') - 'projectDetails', repeat('b', 64), 't-lead-secret')$$,
  'P0422', null, 'project details are required');
select throws_ok($$select public.submit_lead((select j from v where k = 'ok'), 'not-a-hash', 't-lead-secret')$$,
  'P0422', null, 'the ip hash must be a sha256 hex');
select lives_ok($$select public.submit_lead((select j from v where k = 'ok'), repeat('a', 64), 't-lead-secret')$$, 'second lead');
select lives_ok($$select public.submit_lead((select j from v where k = 'ok'), repeat('a', 64), 't-lead-secret')$$, 'third lead');
select throws_ok($$select public.submit_lead((select j from v where k = 'ok'), repeat('a', 64), 't-lead-secret')$$,
  'P0429', null, 'a fourth lead from one address within 10 minutes is rate limited');
select throws_ok($$select count(*) from public.leads$$, '42501', null, 'anon cannot read leads');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "50000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is((select count(*)::int from public.leads), 0, 'a non-admin sees no leads');
select throws_ok($$select public.update_lead((select id from public.leads where email = 'pgtap-lead@example.com' limit 1), 'spam', null)$$,
  '42501', null, 'a non-admin cannot update leads');

select set_config('request.jwt.claims', '{"sub": "50000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is((select count(*)::int from public.leads where email = 'pgtap-lead@example.com'), 3, 'an admin sees the leads');
select is((select email from public.leads where email ilike 'pgtap-lead@%' limit 1), 'pgtap-lead@example.com', 'emails are stored lower-case');
select is((select utm from public.leads where email = 'pgtap-lead@example.com' limit 1), '{"source": "google"}'::jsonb, 'only known utm keys are kept');
select is((select source_path from public.leads where email = 'pgtap-lead@example.com' limit 1), '/services/mvp-development-services', 'the source path is kept');
select lives_ok($$select public.update_lead((select id from public.leads where email = 'pgtap-lead@example.com' limit 1), 'contacted', 'Called back')$$,
  'an admin updates a lead');
select throws_ok($$select public.update_lead((select id from public.leads where email = 'pgtap-lead@example.com' limit 1), 'won', null)$$,
  'P0422', null, 'statuses are a fixed list');

select * from finish();
rollback;
