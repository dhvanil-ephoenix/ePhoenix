-- pgTAP checks for 20261210100000_tech_stack.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into public.media (id, path, mime, bytes, width, height, alt)
values ('55000000-0000-4000-8000-0000000000a1', '2026/12/tech-icon.png', 'image/png', 100, 64, 64, 'Cloud');

create temp table fx (k text primary key, v jsonb) on commit drop;
insert into fx values
  ('stack', '{"id": "55000000-0000-4000-8000-000000000001", "type": "tech_stack", "hidden": false,
    "data": {"eyebrow": null, "heading": "Our stack", "intro": "What we build with.",
             "design": {"tone": "tint", "head": "split"},
             "groups": [
               {"name": "Cloud", "icon": "55000000-0000-4000-8000-0000000000a1", "summary": "Where it runs",
                "tools": ["AWS", "Azure", "Google Cloud"]},
               {"name": "Data", "icon": null, "summary": null, "tools": ["PostgreSQL"]}]}}'),
  ('statement', '{"id": "55000000-0000-4000-8000-000000000002", "type": "statement", "hidden": false,
    "data": {"statement": "We ship.", "highlight": null, "source": null, "link": null}}');

create function pg_temp.with(path text[], value jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_set((select v from fx where k = 'stack'), $1, $2))
$$;

select lives_ok($$select public._validate_sections(jsonb_build_array(
    (select v from fx where k = 'stack'), (select v from fx where k = 'statement')))$$,
  'a tech stack is valid beside the other new blocks');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,groups}',
    jsonb_build_array((select v -> 'data' -> 'groups' -> 0 from fx where k = 'stack'))))$$,
  'P0422', null, 'a tech stack needs at least two groups');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,groups,1,tools}', '[]'))$$,
  'P0422', null, 'each group needs a tool');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,groups,1,tools}',
    (select jsonb_agg(format('Tool %s', x)) from generate_series(1, 17) x)))$$,
  'P0422', null, 'a group holds at most 16 tools');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,groups,1,tools}',
    jsonb_build_array(repeat('x', 41))))$$,
  'P0422', null, 'a tool name is at most 40 characters');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,groups,0,icon}',
    '"55000000-0000-4000-8000-0000000000ff"'))$$,
  'P0422', null, 'a group icon must be in the media library');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,groups,0,name}', '""'))$$,
  'P0422', null, 'each group needs a name');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,design}', '{"layout": "grid"}'))$$,
  'P0422', null, 'a tech stack has no layouts to choose from');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,heading}', 'null'))$$,
  'P0422', null, 'a tech stack needs a heading');
select throws_ok($$select public._validate_sections(jsonb_build_array(
    (select v from fx where k = 'stack'),
    jsonb_set((select v from fx where k = 'statement'), '{data,highlight}', '"never"')))$$,
  'P0422', null, 'the earlier new blocks keep their checks');

select ok(not has_function_privilege('authenticated', 'public._validate_sections(jsonb)', 'execute'),
  'authenticated cannot call the validator');

select * from finish();
rollback;
