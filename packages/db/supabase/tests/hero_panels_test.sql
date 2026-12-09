-- pgTAP checks for 20261206100000_hero_panels.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into storage.objects (bucket_id, name) values ('media', '2026/12/panels-photo.png');
insert into public.media (id, path, width, height, mime, bytes, alt) values
  ('53000000-0000-4000-8000-0000000000a1', '2026/12/panels-photo.png', 1600, 900, 'image/png', 1000, 'Photo');

create function pg_temp.hero(extra jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'id', '53000000-0000-4000-8000-0000000000b1', 'type', 'hero', 'hidden', false,
    'data', jsonb_build_object('headline', 'Software that ships', 'eyebrow', 'Home',
      'image', '53000000-0000-4000-8000-0000000000a1') || extra))
$$;
create function pg_temp.slide(extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('label', 'Our work', 'headline', 'Platforms in production', 'text', null,
    'image', '53000000-0000-4000-8000-0000000000a1', 'focal', null, 'link', null) || extra
$$;

select lives_ok($$select public._validate_sections(pg_temp.hero('{}'))$$,
  'a hero stored before panels is still valid');
select lives_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'design', '{"layout": "panels"}'::jsonb,
    'slides', jsonb_build_array(
      pg_temp.slide(jsonb_build_object('focal', '{"x": 20, "y": 80}'::jsonb,
        'link', '{"label": "See our work", "href": "/case-studies"}'::jsonb)),
      pg_temp.slide()))))$$,
  'the hero takes the panels layout with 2 more panels');
select lives_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'design', '{"layout": "standard"}'::jsonb, 'slides', jsonb_build_array(pg_temp.slide()))))$$,
  'the standard hero may keep panels it does not show');
select throws_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'design', '{"layout": "panels"}'::jsonb, 'slides', jsonb_build_array(pg_temp.slide()))))$$,
  'P0422', null, 'photo panels need at least 2 more panels');
select throws_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'slides', (select jsonb_agg(pg_temp.slide()) from generate_series(1, 5)))))$$,
  'P0422', null, 'the hero holds at most 4 more panels');
select throws_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'slides', jsonb_build_array(pg_temp.slide('{"image": "53000000-0000-4000-8000-0000000000ff"}')))))$$,
  'P0422', null, 'a panel photo must be in the media library');
select throws_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'slides', jsonb_build_array(pg_temp.slide('{"image": null}')))))$$,
  'P0422', null, 'a panel needs a photo');
select throws_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'slides', jsonb_build_array(pg_temp.slide('{"headline": ""}')))))$$,
  'P0422', null, 'a panel needs a headline');
select throws_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'slides', jsonb_build_array(pg_temp.slide('{"focal": {"x": 120, "y": 10}}')))))$$,
  'P0422', null, 'a panel focal point stays within the photo');
select throws_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'slides', jsonb_build_array(pg_temp.slide('{"link": {"label": "Go", "href": "javascript:alert(1)"}}')))))$$,
  'P0422', null, 'a panel button link must be safe');
select throws_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object(
    'design', '{"layout": "carousel"}'::jsonb)))$$,
  'P0422', null, 'the hero refuses another block''s layout');
select throws_ok($$select public._validate_sections(pg_temp.hero(jsonb_build_object('headline', null)))$$,
  'P0422', null, 'the hero''s own checks still apply');

select ok(not has_function_privilege('anon', 'public._validate_sections_v6(jsonb)', 'execute'),
  'anon cannot call the previous validator');

select * from finish();
rollback;
