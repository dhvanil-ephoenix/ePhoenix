-- pgTAP checks for 20261209100000_statement_engagement.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

create temp table fx (k text primary key, v jsonb) on commit drop;
insert into fx values
  ('statement', '{"id": "53000000-0000-4000-8000-000000000001", "type": "statement", "hidden": false,
    "data": {"eyebrow": null, "statement": "Teams ship 40% faster in their first quarter.",
             "highlight": "40% faster", "source": "Recent projects",
             "link": {"label": "See how", "href": "/work"}, "design": {"tone": "dark"}}}'),
  ('engagement', '{"id": "53000000-0000-4000-8000-000000000002", "type": "engagement", "hidden": false,
    "data": {"eyebrow": "Ways to work", "heading": "Pick the model that fits", "intro": null,
             "itemTag": "h3", "design": {"tone": "tint", "head": "stacked"},
             "models": [
               {"name": "Fixed price", "tagline": "A set scope", "bestFor": "Clear projects",
                "points": ["Clear budget", "Agreed milestones"], "link": null, "recommended": false},
               {"name": "Dedicated team", "points": [], "link": {"label": "Talk to us", "href": "/contact"},
                "recommended": true}]}}'),
  ('cards', '{"id": "53000000-0000-4000-8000-000000000003", "type": "cards", "hidden": false,
    "data": {"heading": "What we do", "intro": null, "variant": "capability", "columns": 3,
             "items": [{"title": "One", "text": "First"}]}}');

create function pg_temp.with(k text, path text[], value jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_set((select v from fx where fx.k = $1), $2, $3))
$$;

-- Valid sections, beside the older blocks.
select lives_ok($$select public._validate_sections(jsonb_build_array(
    (select v from fx where k = 'statement'), (select v from fx where k = 'engagement'),
    (select v from fx where k = 'cards')))$$,
  'a statement and ways of working are valid beside other sections');
select lives_ok($$select public._validate_sections(pg_temp.with('statement', '{data,highlight}', 'null'))$$,
  'a statement needs no highlight');

-- Statement.
select throws_ok($$select public._validate_sections(pg_temp.with('statement', '{data,statement}', '""'))$$,
  'P0422', null, 'a statement needs its sentence');
select throws_ok($$select public._validate_sections(pg_temp.with('statement', '{data,statement}',
    to_jsonb(repeat('x', 241))))$$,
  'P0422', null, 'a statement is at most 240 characters');
select throws_ok($$select public._validate_sections(pg_temp.with('statement', '{data,highlight}', '"50% faster"'))$$,
  'P0422', null, 'the highlighted words must be in the statement');
select throws_ok($$select public._validate_sections(pg_temp.with('statement', '{data,link}', '{"label": "See how"}'))$$,
  'P0422', null, 'a statement link needs an address');
select throws_ok($$select public._validate_sections(pg_temp.with('statement', '{data,design}', '{"layout": "grid"}'))$$,
  'P0422', null, 'a statement has no layouts to choose from');
select throws_ok($$select public._validate_sections(pg_temp.with('statement', '{data,design}', '{"tone": "navy"}'))$$,
  'P0422', null, 'a statement checks its design options');

-- Ways of working.
select throws_ok($$select public._validate_sections(pg_temp.with('engagement', '{data,models}',
    (select v -> 'data' -> 'models' -> 0 from fx where k = 'engagement') || '[]'::jsonb))$$,
  'P0422', null, 'ways of working need at least two');
select throws_ok($$select public._validate_sections(pg_temp.with('engagement', '{data,models,0,recommended}', 'true'))$$,
  'P0422', null, 'only one way of working can be recommended');
select throws_ok($$select public._validate_sections(pg_temp.with('engagement', '{data,models,0,name}', '""'))$$,
  'P0422', null, 'each way of working needs a name');
select throws_ok($$select public._validate_sections(pg_temp.with('engagement', '{data,models,0,points}',
    '["1", "2", "3", "4", "5", "6", "7"]'))$$,
  'P0422', null, 'a way of working lists at most six points');
select throws_ok($$select public._validate_sections(pg_temp.with('engagement', '{data,models,0,points}',
    jsonb_build_array(repeat('x', 91))))$$,
  'P0422', null, 'a point is at most 90 characters');
select throws_ok($$select public._validate_sections(pg_temp.with('engagement', '{data,models,0,recommended}', '"yes"'))$$,
  'P0422', null, 'recommended is on or off');
select throws_ok($$select public._validate_sections(pg_temp.with('engagement', '{data,heading}', 'null'))$$,
  'P0422', null, 'ways of working need a heading');
select throws_ok($$select public._validate_sections(pg_temp.with('engagement', '{data,itemTag}', '"h1"'))$$,
  'P0422', null, 'ways of working check their item title tag');

-- The page-wide checks and the older checks still run.
select throws_ok($$select public._validate_sections(jsonb_build_array(
    (select v from fx where k = 'statement'),
    jsonb_set((select v from fx where k = 'engagement'), '{id}', '"53000000-0000-4000-8000-000000000001"')))$$,
  'P0422', null, 'two sections may not share an id');
select throws_ok($$select public._validate_sections(pg_temp.with('cards', '{data,items}', '[]'))$$,
  'P0422', null, 'the older blocks keep their own checks');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    (select v from fx where k = 'cards'), '{type}', '"nonsense"')))$$,
  'P0422', null, 'an unknown type is still refused');

select ok(not has_function_privilege('anon', 'public._validate_sections(jsonb)', 'execute'),
  'anon cannot call the validator');
select ok(not has_function_privilege('authenticated', 'public._check_button(jsonb, text, text)', 'execute'),
  'authenticated cannot call the button check');

select * from finish();
rollback;
