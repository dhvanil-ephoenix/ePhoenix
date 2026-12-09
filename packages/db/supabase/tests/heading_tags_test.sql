-- pgTAP checks for 20261117100000_heading_tags.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

create temp table fx (k text primary key, v jsonb) on commit drop;
insert into fx values
  ('process', '{"id": "40000000-0000-4000-8000-000000000001", "type": "process", "hidden": false,
    "data": {"heading": "How we work", "intro": null,
             "steps": [{"title": "One", "text": "First"}, {"title": "Two", "text": "Second"}]}}');

-- As designed: the options absent, or null.
select lives_ok(
  $$select public._validate_sections(jsonb_build_array((select v from fx where k = 'process')))$$,
  'a section without heading options is valid');
select lives_ok(
  $$select public._validate_sections(jsonb_build_array(jsonb_set((select v from fx where k = 'process'),
      '{data}', (select v -> 'data' from fx where k = 'process')
                || '{"headingTag": null, "headingSize": null, "itemTag": null}')))$$,
  'null heading options are valid');

-- Chosen values.
select lives_ok(
  $$select public._validate_sections(jsonb_build_array(jsonb_set((select v from fx where k = 'process'),
      '{data}', (select v -> 'data' from fx where k = 'process')
                || '{"headingTag": "h3", "headingSize": "small", "itemTag": "h4"}')))$$,
  'a chosen tag, size and item tag are valid');
select lives_ok(
  $$select public._validate_sections(jsonb_build_array(jsonb_set((select v from fx where k = 'process'),
      '{data}', (select v -> 'data' from fx where k = 'process') || '{"headingTag": "p"}')))$$,
  'a heading may be a plain paragraph');

-- Refused values.
select throws_ok(
  $$select public._validate_sections(jsonb_build_array(jsonb_set((select v from fx where k = 'process'),
      '{data}', (select v -> 'data' from fx where k = 'process') || '{"headingTag": "div"}')))$$,
  'P0422', null, 'a heading tag outside h1–h6 and p is refused');
select throws_ok(
  $$select public._validate_sections(jsonb_build_array(jsonb_set((select v from fx where k = 'process'),
      '{data}', (select v -> 'data' from fx where k = 'process') || '{"headingSize": "huge"}')))$$,
  'P0422', null, 'an unknown heading size is refused');
select throws_ok(
  $$select public._validate_sections(jsonb_build_array(jsonb_set((select v from fx where k = 'process'),
      '{data}', (select v -> 'data' from fx where k = 'process') || '{"itemTag": "h1"}')))$$,
  'P0422', null, 'an item title is never an h1');
select throws_ok(
  $$select public._validate_sections(jsonb_build_array(jsonb_set((select v from fx where k = 'process'),
      '{data}', (select v -> 'data' from fx where k = 'process') || '{"headingTag": 2}')))$$,
  'P0422', null, 'a heading tag must be a string');

-- The original checks still run behind the new ones.
select throws_ok(
  $$select public._validate_sections(jsonb_build_array(jsonb_set((select v from fx where k = 'process'),
      '{data,steps}', '[{"title": "Only one", "text": "x"}]')))$$,
  'P0422', null, 'the section''s own checks still apply');

-- Not callable by site visitors or signed-in users directly.
select ok(not has_function_privilege('anon', 'public._validate_sections(jsonb)', 'execute'),
  'anon cannot call the validator');
select ok(not has_function_privilege('authenticated', 'public._check_heading_style(jsonb, int)', 'execute'),
  'authenticated cannot call the heading check');

select * from finish();
rollback;
