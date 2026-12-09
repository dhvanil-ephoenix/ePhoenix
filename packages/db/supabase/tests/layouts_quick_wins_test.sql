-- pgTAP checks for 20261204100000_layouts_quick_wins.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into public.testimonials (id, quote, author) values
  ('51000000-0000-4000-8000-000000000001', 'They shipped on time.', 'A client'),
  ('51000000-0000-4000-8000-000000000002', 'Clear and calm.', 'Another client');

create function pg_temp.section(kind text, data jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'id', '51000000-0000-4000-8000-0000000000a1', 'type', kind, 'hidden', false, 'data', data))
$$;
create function pg_temp.form(extra jsonb) returns jsonb language sql as $$
  select pg_temp.section('lead_form', '{"heading": "Talk", "intro": null, "submitLabel": "Send",
    "successMessage": "Thanks", "showContact": true}'::jsonb || extra)
$$;

-- Stats layouts.
select lives_ok($$select public._validate_sections(pg_temp.section('stats',
    '{"heading": "Ten years in", "statIds": [], "design": {"layout": "split"}}'))$$,
  'stats take the split layout');
select lives_ok($$select public._validate_sections(pg_temp.section('stats',
    '{"heading": null, "statIds": [], "design": {"layout": "grid"}}'))$$,
  'stats take the grid layout');
select throws_ok($$select public._validate_sections(pg_temp.section('stats',
    '{"heading": null, "statIds": [], "design": {"layout": "carousel"}}'))$$,
  'P0422', null, 'stats refuse another block''s layout');

-- Collection cards.
select lives_ok($$select public._validate_sections(pg_temp.section('collection_grid',
    '{"heading": "Insights", "intro": null, "collection": "posts", "groupByCategory": false,
      "limit": 4, "design": {"layout": "cards"}}'))$$,
  'a collection takes the cards layout');

-- Lead form quotes.
select lives_ok($$select public._validate_sections(pg_temp.form('{"testimonialIds": []}'))$$,
  'a lead form without quotes is valid');
select lives_ok($$select public._validate_sections(pg_temp.form(
    '{"testimonialIds": ["51000000-0000-4000-8000-000000000001", "51000000-0000-4000-8000-000000000002"]}'))$$,
  'a lead form takes several quotes');
select lives_ok($$select public._validate_sections(pg_temp.form(
    '{"testimonialId": "51000000-0000-4000-8000-000000000001"}'))$$,
  'a lead form stored with one quote is still valid');
select throws_ok($$select public._validate_sections(pg_temp.form(
    '{"testimonialIds": ["51000000-0000-4000-8000-0000000000ff"]}'))$$,
  'P0422', null, 'every quote must exist');
select throws_ok($$select public._validate_sections(pg_temp.form(
    '{"testimonialIds": ["51000000-0000-4000-8000-000000000001", "51000000-0000-4000-8000-000000000001"]}'))$$,
  'P0422', null, 'a quote is listed once');
select throws_ok($$select public._validate_sections(pg_temp.form(jsonb_build_object('testimonialIds',
    (select jsonb_agg(format('51000000-0000-4000-8000-%s', lpad(i::text, 12, '0'))) from generate_series(1, 7) i))))$$,
  'P0422', null, 'a lead form holds at most 6 quotes');

-- The older checks still run behind the new ones.
select throws_ok($$select public._validate_sections(pg_temp.form('{"submitLabel": null, "testimonialIds": []}'))$$,
  'P0422', null, 'the lead form''s own checks still apply');

select ok(not has_function_privilege('anon', 'public._validate_sections_v5(jsonb)', 'execute'),
  'anon cannot call the previous validator');
select ok(not exists (select 1 from pg_proc where proname = '_upgrade_lead_forms'),
  'the one-off rewrite is gone');

select * from finish();
rollback;
