-- pgTAP checks for 20261203100000_section_design.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

create temp table fx (k text primary key, v jsonb) on commit drop;
insert into fx values
  ('cards', '{"id": "50000000-0000-4000-8000-000000000001", "type": "cards", "hidden": false,
    "data": {"heading": "What we do", "intro": null, "variant": "capability", "columns": 3,
             "items": [{"title": "One", "text": "First"}]}}'),
  ('tabs', '{"id": "50000000-0000-4000-8000-000000000002", "type": "tabs", "hidden": false,
    "data": {"heading": "Industries", "items": [
      {"label": "Finance", "title": null, "body": {"root": {"type": "root", "children": []}}, "image": null},
      {"label": "Health", "body": {"root": {"type": "root", "children": []}}}]}}'),
  ('accordion', '{"id": "50000000-0000-4000-8000-000000000003", "type": "accordion", "hidden": false,
    "data": {"heading": "Tools", "firstOpen": true, "image": null,
             "items": [{"title": "Cloud", "body": {"root": {"type": "root", "children": []}}}]}}'),
  ('comparison', '{"id": "50000000-0000-4000-8000-000000000004", "type": "comparison", "hidden": false,
    "data": {"heading": "Product vs project", "columnA": "Project", "columnB": "Product",
             "columnC": null, "highlight": "b", "rows": [{"label": "Focus", "a": "Scope", "b": "Outcomes"}]}}'),
  ('nav', '{"id": "50000000-0000-4000-8000-000000000005", "type": "jump_nav", "hidden": false,
    "data": {"label": "On this page", "cta": {"label": "Get in touch", "href": "/contact"},
             "design": {"layout": "rail"}}}'),
  ('nav2', '{"id": "50000000-0000-4000-8000-000000000006", "type": "jump_nav", "hidden": false,
    "data": {"label": null, "cta": null}}');

create function pg_temp.with_design(k text, design jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_set((select v from fx where fx.k = $1),
    '{data,design}', $2))
$$;

-- Design options.
select lives_ok($$select public._validate_sections(jsonb_build_array((select v from fx where k = 'cards')))$$,
  'a section without a design is valid');
select lives_ok($$select public._validate_sections(pg_temp.with_design('cards', 'null'))$$,
  'a null design is valid');
select lives_ok($$select public._validate_sections(pg_temp.with_design('cards',
    '{"tone": "dark", "spacing": "compact", "head": "stacked", "layout": "carousel", "navLabel": "What we do"}'))$$,
  'chosen design options are valid');
select lives_ok($$select public._validate_sections(pg_temp.with_design('cards',
    '{"tone": null, "spacing": null, "head": null, "layout": null, "navLabel": null}'))$$,
  'design options left as designed are valid');
select throws_ok($$select public._validate_sections(pg_temp.with_design('cards', '{"tone": "navy"}'))$$,
  'P0422', null, 'an unknown tone is refused');
select throws_ok($$select public._validate_sections(pg_temp.with_design('cards', '{"spacing": "tight"}'))$$,
  'P0422', null, 'an unknown spacing is refused');
select throws_ok($$select public._validate_sections(pg_temp.with_design('cards', '{"layout": "rail"}'))$$,
  'P0422', null, 'another block''s layout is refused');
select throws_ok($$select public._validate_sections(pg_temp.with_design('cards',
    jsonb_build_object('navLabel', repeat('x', 41))))$$,
  'P0422', null, 'a jump-nav label over 40 characters is refused');
select throws_ok($$select public._validate_sections(pg_temp.with_design('cards', '"dark"'))$$,
  'P0422', null, 'a design must be a set of options');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    jsonb_set((select v from fx where k = 'cards'), '{type}', '"faq"'),
    '{data}', '{"heading": null, "intro": null, "faqIds": ["50000000-0000-4000-8000-0000000000aa"], "design": {"layout": "grid"}}')))$$,
  'P0422', null, 'a block without layouts refuses one');

-- New blocks.
select lives_ok($$select public._validate_sections(jsonb_build_array(
    (select v from fx where k = 'tabs'), (select v from fx where k = 'accordion'),
    (select v from fx where k = 'comparison'), (select v from fx where k = 'nav')))$$,
  'tabs, accordion, comparison and jump-nav sections are valid');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    (select v from fx where k = 'tabs'), '{data,items}', (select v -> 'data' -> 'items' -> 0 from fx where k = 'tabs')
      || '[]'::jsonb)))$$,
  'P0422', null, 'tabs need at least two tabs');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    (select v from fx where k = 'tabs'), '{data,items,0,body}', '"plain"')))$$,
  'P0422', null, 'a tab''s text must be rich text');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    (select v from fx where k = 'tabs'), '{data,items,0,image}', '"50000000-0000-4000-8000-0000000000ff"')))$$,
  'P0422', null, 'a tab image must be in the media library');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    (select v from fx where k = 'accordion'), '{data,firstOpen}', '"yes"')))$$,
  'P0422', null, 'an accordion''s first-open option is a boolean');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    (select v from fx where k = 'comparison'), '{data,highlight}', '"d"')))$$,
  'P0422', null, 'a comparison stands out one of its own columns');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    (select v from fx where k = 'comparison'), '{data,rows}', '[]')))$$,
  'P0422', null, 'a comparison needs a row');
select throws_ok($$select public._validate_sections(jsonb_build_array(
    (select v from fx where k = 'nav'), (select v from fx where k = 'nav2')))$$,
  'P0422', null, 'a page holds at most one jump-nav');
select throws_ok($$select public._validate_sections(jsonb_build_array(
    (select v from fx where k = 'tabs'), (select v from fx where k = 'tabs')))$$,
  'P0422', null, 'section ids stay unique across new and old types');

-- New fields on existing blocks.
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_build_object(
    'id', '50000000-0000-4000-8000-000000000007', 'type', 'cta_banner', 'hidden', false,
    'data', '{"heading": "Ready?", "cta": {"label": "Go", "href": "/contact"},
              "image": "50000000-0000-4000-8000-0000000000ff"}'::jsonb)))$$,
  'P0422', null, 'a banner image must be in the media library');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_build_object(
    'id', '50000000-0000-4000-8000-000000000008', 'type', 'lead_form', 'hidden', false,
    'data', '{"heading": "Talk", "submitLabel": "Send", "successMessage": "Thanks",
              "showContact": true, "testimonialId": "50000000-0000-4000-8000-0000000000ff"}'::jsonb)))$$,
  'P0422', null, 'a quote beside the form must exist');

-- The older checks still run behind the new ones.
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    (select v from fx where k = 'cards'), '{data,items}', '[]')))$$,
  'P0422', null, 'the section''s own checks still apply');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_set(
    (select v from fx where k = 'tabs'), '{data,headingTag}', '"div"')))$$,
  'P0422', null, 'new blocks check their heading tag too');

select ok(not has_function_privilege('anon', 'public._validate_sections(jsonb)', 'execute'),
  'anon cannot call the validator');
select ok(not has_function_privilege('authenticated', 'public._check_section_design(text, jsonb, int)', 'execute'),
  'authenticated cannot call the design check');

select * from finish();
rollback;
