-- pgTAP checks for 20261205100000_stacked_cards_gallery.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('52000000-0000-4000-8000-000000000001', 'gallery-editor@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('52000000-0000-4000-8000-000000000001', 'owner');
insert into storage.objects (bucket_id, name) values
  ('media', '2026/12/gallery-icon.png'), ('media', '2026/12/gallery-photo.png');
insert into public.media (id, path, width, height, mime, bytes, alt) values
  ('52000000-0000-4000-8000-0000000000a1', '2026/12/gallery-icon.png', 96, 96, 'image/png', 1000, 'Icon'),
  ('52000000-0000-4000-8000-0000000000a2', '2026/12/gallery-photo.png', 1600, 900, 'image/png', 1000, 'Photo');

select vault.create_secret('http://host.docker.internal:3101/api/revalidate', 'revalidate_url')
 where not exists (select 1 from vault.secrets where name = 'revalidate_url');
select vault.create_secret(repeat('s', 64), 'revalidate_secret')
 where not exists (select 1 from vault.secrets where name = 'revalidate_secret');

create function pg_temp.tabs(items jsonb, layout text default 'stack') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'id', '52000000-0000-4000-8000-0000000000b1', 'type', 'tabs', 'hidden', false,
    'data', jsonb_build_object('heading', 'What we do', 'eyebrow', null, 'intro', null, 'items', items,
                               'design', jsonb_build_object('layout', layout))))
$$;
create function pg_temp.item(extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('label', 'Cloud', 'title', null, 'image', null,
    'body', '{"root": {"type": "root", "children": []}}'::jsonb) || extra
$$;

-- ── Stacked cards ─────────────────────────────────────────────────────────
select lives_ok($$select public._validate_sections(pg_temp.tabs(jsonb_build_array(
    pg_temp.item(jsonb_build_object('icon', '52000000-0000-4000-8000-0000000000a1',
      'image', '52000000-0000-4000-8000-0000000000a2',
      'link', jsonb_build_object('label', 'See cloud', 'href', '/services/cloud'))),
    pg_temp.item(jsonb_build_object('icon', null, 'link', null)))))$$,
  'tabs take the stack layout, with an icon and a button per item');
select lives_ok($$select public._validate_sections(pg_temp.tabs(jsonb_build_array(pg_temp.item(), pg_temp.item()), 'vertical'))$$,
  'tabs stored before icons and buttons are still valid');
select throws_ok($$select public._validate_sections(pg_temp.tabs(jsonb_build_array(
    pg_temp.item(jsonb_build_object('icon', '52000000-0000-4000-8000-0000000000ff')), pg_temp.item())))$$,
  'P0422', null, 'an item icon must be in the media library');
select throws_ok($$select public._validate_sections(pg_temp.tabs(jsonb_build_array(
    pg_temp.item(jsonb_build_object('link', jsonb_build_object('label', 'Go', 'href', null))), pg_temp.item())))$$,
  'P0422', null, 'a button needs a link');
select throws_ok($$select public._validate_sections(pg_temp.tabs(jsonb_build_array(
    pg_temp.item(jsonb_build_object('link', jsonb_build_object('label', 'Go', 'href', 'javascript:alert(1)'))), pg_temp.item())))$$,
  'P0422', null, 'a button link must be safe');
select throws_ok($$select public._validate_sections(pg_temp.tabs(jsonb_build_array(
    pg_temp.item(jsonb_build_object('link', 'Go')), pg_temp.item())))$$,
  'P0422', null, 'a button is a label and a link');

-- ── Gallery ───────────────────────────────────────────────────────────────
select lives_ok($$select public._validate_sections(jsonb_build_array(jsonb_build_object(
    'id', '52000000-0000-4000-8000-0000000000b2', 'type', 'collection_grid', 'hidden', false,
    'data', '{"heading": "Industries", "intro": null, "collection": "industries", "groupByCategory": false,
              "limit": null, "design": {"layout": "gallery"}}'::jsonb)))$$,
  'a collection takes the gallery layout');

-- ── The industry icon through publish, versions, restore and media usage ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "52000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);

select throws_ok($$select public.save_draft('industry', '52000000-0000-4000-8000-000000000301',
    '{"slug": "pgtap-icon-bad", "name": "Bad", "summary": "No such icon.", "icon_media_id": "52000000-0000-4000-8000-0000000000ff"}')$$,
  'P0422', null, 'an industry icon must be in the media library');
select lives_ok($$select public.apply_publish(public.save_draft('industry', '52000000-0000-4000-8000-000000000301',
    '{"slug": "pgtap-icon", "name": "Logistics", "summary": "Fleets and freight.", "icon_media_id": "52000000-0000-4000-8000-0000000000a1"}'))$$,
  'an industry publishes with an icon');
select is((select icon_media_id::text from public.industries where slug = 'pgtap-icon'),
  '52000000-0000-4000-8000-0000000000a1', 'the icon is stored');
select is((select count(*)::int from public.media_usage('52000000-0000-4000-8000-0000000000a1')
            where entity_type = 'industry'), 1, 'media usage lists the industry using the icon');
select lives_ok($$select public.apply_publish(public.save_draft('industry', '52000000-0000-4000-8000-000000000301',
    '{"slug": "pgtap-icon", "name": "Logistics", "summary": "Fleets and freight.", "icon_media_id": null}'))$$,
  'the icon is taken off');
select is((select icon_media_id from public.industries where slug = 'pgtap-icon'), null, 'and the column is cleared');
select lives_ok($$select public.restore_version((select id from public.list_versions('industry',
    '52000000-0000-4000-8000-000000000301') where event = 'published' order by seq asc limit 1), 'publish')$$,
  'restoring the first version');
select is((select icon_media_id::text from public.industries where slug = 'pgtap-icon'),
  '52000000-0000-4000-8000-0000000000a1', 'brings the icon back');
select lives_ok($$select public.apply_publish(public.save_draft('industry', '52000000-0000-4000-8000-000000000301', '{}', 'delete'))$$,
  'an industry with an icon deletes');

reset role;
select ok(not has_function_privilege('anon', 'public._apply_catalog_v1(public.publish_queue)', 'execute'),
  'anon cannot call the previous apply step');
select ok(not has_function_privilege('authenticated', 'public._media_usage_v3(uuid)', 'execute'),
  'the previous media usage is internal');

select * from finish();
rollback;
