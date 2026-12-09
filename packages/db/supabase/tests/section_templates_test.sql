-- pgTAP checks for 20261119100000_section_templates.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

create temp table fx (k text primary key, v jsonb) on commit drop;
insert into fx values
  -- A template's one section: a small custom section.
  ('section', '{"id": "60000000-0000-4000-8000-000000000001", "type": "custom", "hidden": false,
    "data": {"name": null,
             "style": {"background": "sheet", "photo": null, "spacing": "normal", "width": "normal", "align": "start"},
             "rows": [{"id": "60000000-0000-4000-8000-000000000010", "layout": "1", "gap": "normal", "valign": "start",
                       "phoneOrder": "normal", "columns": [{"id": "60000000-0000-4000-8000-000000000011", "elements": [
                         {"type": "heading", "id": "60000000-0000-4000-8000-000000000012", "align": null, "hideOn": null,
                          "motion": null, "text": "Shared", "tag": "h2", "size": null, "colour": null}]}]}]}}');

create function pg_temp.template(sections jsonb) returns jsonb language sql as $$
  select jsonb_build_object('name', 'Promo', 'sections', sections);
$$;
create function pg_temp.shared(template_id text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'type', 'shared_section',
    'hidden', false, 'data', jsonb_build_object('templateId', template_id)));
$$;

-- ── A template's payload ────────────────────────────────────────────────
select lives_ok(
  $$select public._validate_payload('section_template', '60000000-0000-4000-8000-0000000000a1', 'upsert',
     pg_temp.template(jsonb_build_array((select v from fx where k = 'section'))))$$,
  'a template of one custom section is valid');
select throws_ok(
  $$select public._validate_payload('section_template', '60000000-0000-4000-8000-0000000000a1', 'upsert',
     pg_temp.template('[]'))$$,
  'P0422', null, 'a template needs its one section');
select throws_ok(
  $$select public._validate_payload('section_template', '60000000-0000-4000-8000-0000000000a1', 'upsert',
     pg_temp.template(jsonb_build_array((select v from fx where k = 'section'),
       jsonb_set((select v from fx where k = 'section'), '{id}', '"60000000-0000-4000-8000-000000000002"'))))$$,
  'P0422', null, 'a template holds one section, not two');
select throws_ok(
  $$select public._validate_payload('section_template', '60000000-0000-4000-8000-0000000000a1', 'upsert',
     pg_temp.template(pg_temp.shared('60000000-0000-4000-8000-0000000000a9')))$$,
  'P0422', null, 'a template cannot hold a shared section');
select throws_ok(
  $$select public._validate_payload('section_template', '60000000-0000-4000-8000-0000000000a1', 'upsert',
     pg_temp.template(jsonb_build_array(jsonb_set((select v from fx where k = 'section'),
       '{data,rows,0,layout}', '"1-1-1"'))))$$,
  'P0422', null, 'the template''s section is checked like any other');
select throws_ok(
  $$select public._validate_payload('section_template', '60000000-0000-4000-8000-0000000000a1', 'upsert',
     jsonb_build_object('name', '', 'sections', jsonb_build_array((select v from fx where k = 'section'))))$$,
  'P0422', null, 'a template needs a name');

-- ── Publishing a template ───────────────────────────────────────────────
insert into public.publish_queue (id, entity_type, entity_key, action, payload)
values ('60000000-0000-4000-8000-0000000000f1', 'section_template', '60000000-0000-4000-8000-0000000000a1',
        'upsert', pg_temp.template(jsonb_build_array((select v from fx where k = 'section'))));
select is(
  (select public._apply_entity(q) from public.publish_queue q where q.id = '60000000-0000-4000-8000-0000000000f1'),
  array['section-templates'], 'publishing a template revalidates the section-templates tag');
select is((select name from public.section_templates where id = '60000000-0000-4000-8000-0000000000a1'),
  'Promo', 'the template is stored');
select is(public._tags_for('section_template', 'x'), array['section-templates'], 'its cache tag');

-- ── Shared sections ─────────────────────────────────────────────────────
select lives_ok($$select public._validate_sections(pg_temp.shared('60000000-0000-4000-8000-0000000000a1'))$$,
  'a shared section of a published template is valid');
select throws_ok($$select public._validate_sections(pg_temp.shared('60000000-0000-4000-8000-0000000000ff'))$$,
  'P0422', null, 'a shared section of a missing template is refused');
select throws_ok($$select public._validate_sections(pg_temp.shared('not-a-uuid'))$$,
  'P0422', null, 'a shared section needs a template id');
select lives_ok(
  $$select public._validate_sections(pg_temp.shared('60000000-0000-4000-8000-0000000000a1')
     || jsonb_build_array(jsonb_set((select v from fx where k = 'section'), '{id}', '"60000000-0000-4000-8000-000000000003"')))$$,
  'a shared section next to a custom one is valid');

-- ── A template in use cannot be deleted ─────────────────────────────────
select lives_ok($$select public._validate_payload('section_template', '60000000-0000-4000-8000-0000000000a1', 'delete', '{}')$$,
  'an unused template can be deleted');
insert into public.pages (id, path, title, sections)
values ('60000000-0000-4000-8000-0000000000b1', '/zz-template-user', 'Template user',
        pg_temp.shared('60000000-0000-4000-8000-0000000000a1'));
select throws_like(
  $$select public._validate_payload('section_template', '60000000-0000-4000-8000-0000000000a1', 'delete', '{}')$$,
  '%used on: Template user%', 'a template in use cannot be deleted, and the error names the page');

select ok(not has_function_privilege('anon', 'public._template_usage(uuid)', 'execute'),
  'visitors cannot list template usage');
select ok(has_table_privilege('anon', 'public.section_templates', 'select'),
  'the site can read templates');
select ok(not has_table_privilege('authenticated', 'public.section_templates', 'insert'),
  'templates are only written through the publishing queue');

select * from finish();
rollback;
