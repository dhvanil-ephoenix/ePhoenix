-- pgTAP checks for 20261211100000_offices.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

create temp table fx (k text primary key, v jsonb) on commit drop;
insert into fx values
  ('offices', '{"id": "56000000-0000-4000-8000-000000000001", "type": "offices", "hidden": false,
    "data": {"eyebrow": null, "heading": "Where we are", "intro": null, "itemTag": "h3",
             "design": {"tone": "dark"},
             "offices": [
               {"city": "London", "country": "United Kingdom", "kind": "hq", "address": "1 Example Street",
                "phone": "+44 20 0000 0000", "email": "hello@example.com", "lat": 51.5072, "lng": -0.1276},
               {"city": "Pune", "country": "India", "kind": "delivery", "address": null, "phone": null,
                "email": null, "lat": null, "lng": null}]}}'),
  ('stack', '{"id": "56000000-0000-4000-8000-000000000002", "type": "tech_stack", "hidden": false,
    "data": {"heading": "Our stack", "groups": [{"name": "A", "tools": ["x"]}, {"name": "B", "tools": ["y"]}]}}');

create function pg_temp.with(path text[], value jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_set((select v from fx where k = 'offices'), $1, $2))
$$;

select lives_ok($$select public._validate_sections(jsonb_build_array(
    (select v from fx where k = 'offices'), (select v from fx where k = 'stack')))$$,
  'offices are valid beside the other new blocks');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices}', '[]'))$$,
  'P0422', null, 'offices need at least one office');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices}',
    (select jsonb_agg(v -> 'data' -> 'offices' -> 1) from fx, generate_series(1, 25) where k = 'offices')))$$,
  'P0422', null, 'at most 24 offices');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices,0,city}', '""'))$$,
  'P0422', null, 'an office needs a city');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices,0,country}', 'null'))$$,
  'P0422', null, 'an office needs a country');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices,0,kind}', '"castle"'))$$,
  'P0422', null, 'an office kind is one of the four');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices,0,phone}', '"call us"'))$$,
  'P0422', null, 'a phone must be a phone number');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices,0,email}', '"hello"'))$$,
  'P0422', null, 'an email must be an email address');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices,0,lng}', 'null'))$$,
  'P0422', null, 'a position needs both latitude and longitude');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices,0,lat}', '91'))$$,
  'P0422', null, 'a latitude stays within -90 to 90');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,offices,0,lng}', '"west"'))$$,
  'P0422', null, 'a position is made of numbers');
select throws_ok($$select public._validate_sections(pg_temp.with('{data,design}', '{"layout": "grid"}'))$$,
  'P0422', null, 'offices have no layouts to choose from');
select throws_ok($$select public._validate_sections(jsonb_build_array(
    (select v from fx where k = 'offices'),
    jsonb_set((select v from fx where k = 'stack'), '{data,groups,0,tools}', '[]')))$$,
  'P0422', null, 'the earlier new blocks keep their checks');

select ok(not has_function_privilege('authenticated', 'public._validate_sections(jsonb)', 'execute'),
  'authenticated cannot call the validator');

select * from finish();
rollback;
