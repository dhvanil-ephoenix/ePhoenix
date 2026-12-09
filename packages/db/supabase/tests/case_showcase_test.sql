-- pgTAP checks for 20261208100000_case_showcase.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('55000000-0000-4000-8000-000000000001', 'showcase-editor@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('55000000-0000-4000-8000-000000000001', 'owner');
insert into storage.objects (bucket_id, name) values
  ('media', '2026/12/showcase-clip.mp4'), ('media', '2026/12/showcase-cover.png');
insert into public.media (id, path, width, height, mime, bytes, alt) values
  ('55000000-0000-4000-8000-0000000000a1', '2026/12/showcase-clip.mp4', 1280, 720, 'video/mp4', 4000000, 'Clip'),
  ('55000000-0000-4000-8000-0000000000a2', '2026/12/showcase-cover.png', 1600, 900, 'image/png', 1000, 'Cover');

select vault.create_secret('http://host.docker.internal:3101/api/revalidate', 'revalidate_url')
 where not exists (select 1 from vault.secrets where name = 'revalidate_url');
select vault.create_secret(repeat('s', 64), 'revalidate_secret')
 where not exists (select 1 from vault.secrets where name = 'revalidate_secret');

create function pg_temp.study(extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('slug', 'pgtap-showcase', 'title', 'A faster checkout', 'summary', 'Fewer steps to pay.',
    'cover_media_id', '55000000-0000-4000-8000-0000000000a2', 'published_at', '2026-12-01') || extra
$$;

-- ── The layout ────────────────────────────────────────────────────────────
select lives_ok($$select public._validate_sections(jsonb_build_array(jsonb_build_object(
    'id', '55000000-0000-4000-8000-0000000000b1', 'type', 'case_studies', 'hidden', false,
    'data', '{"heading": "Work", "intro": null, "caseStudyIds": [], "limit": 4, "design": {"layout": "showcase"}}'::jsonb)))$$,
  'case studies take the showcase layout');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_build_object(
    'id', '55000000-0000-4000-8000-0000000000b2', 'type', 'collection_grid', 'hidden', false,
    'data', '{"heading": "Work", "intro": null, "collection": "case_studies", "groupByCategory": false,
              "limit": null, "design": {"layout": "showcase"}}'::jsonb)))$$,
  'P0422', null, 'other blocks do not');

-- ── The clip and link through publish, versions, restore and media usage ──
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "55000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);

select throws_ok($$select public.save_draft('case_study', '55000000-0000-4000-8000-000000000301',
    pg_temp.study('{"video_media_id": "55000000-0000-4000-8000-0000000000a2"}'))$$,
  'P0422', 'Short video must be a video, not an image.', 'the clip must be a video');
select throws_ok($$select public.save_draft('case_study', '55000000-0000-4000-8000-000000000301',
    pg_temp.study('{"cover_media_id": "55000000-0000-4000-8000-0000000000a1"}'))$$,
  'P0422', 'Cover image must be an image, not a video.', 'the cover cannot be a video');
select throws_ok($$select public.save_draft('case_study', '55000000-0000-4000-8000-000000000301',
    pg_temp.study('{"video_url": "https://example.com/film.mp4"}'))$$,
  'P0422', 'Video link must be a YouTube or Vimeo link.', 'the link must be a video player');
select throws_ok($$select public.save_draft('case_study', '55000000-0000-4000-8000-000000000301',
    pg_temp.study('{"video_url": "https://calendly.com/someone"}'))$$,
  'P0422', 'Video link must be a YouTube or Vimeo link.', 'an embed that is not a video is refused');

select lives_ok($$select public.apply_publish(public.save_draft('case_study', '55000000-0000-4000-8000-000000000301',
    pg_temp.study('{"video_media_id": "55000000-0000-4000-8000-0000000000a1", "video_url": " https://vimeo.com/76979871 "}')))$$,
  'a case study publishes with a clip and a video link');
select is((select video_media_id::text || ' ' || video_url from public.case_studies where slug = 'pgtap-showcase'),
  '55000000-0000-4000-8000-0000000000a1 https://vimeo.com/76979871', 'both are stored, the link trimmed');
select is((select count(*)::int from public.media_usage('55000000-0000-4000-8000-0000000000a1')
            where entity_type = 'case_study'), 1, 'media usage lists the case study using the clip');
select is((select count(*)::int from public.media_usage('55000000-0000-4000-8000-0000000000a2')
            where entity_type = 'case_study'), 1, 'and lists it once for its cover');

select lives_ok($$select public.apply_publish(public.save_draft('case_study', '55000000-0000-4000-8000-000000000301',
    pg_temp.study('{"video_media_id": null, "video_url": ""}')))$$,
  'the clip and link are taken off');
select is((select video_media_id is null and video_url is null from public.case_studies where slug = 'pgtap-showcase'),
  true, 'and both columns are cleared');
select lives_ok($$select public.restore_version((select id from public.list_versions('case_study',
    '55000000-0000-4000-8000-000000000301') where event = 'published' order by seq asc limit 1), 'publish')$$,
  'restoring the first version');
select is((select video_url from public.case_studies where slug = 'pgtap-showcase'),
  'https://vimeo.com/76979871', 'brings the video link back');
select is((select video_media_id::text from public.case_studies where slug = 'pgtap-showcase'),
  '55000000-0000-4000-8000-0000000000a1', 'and the clip');
select lives_ok($$select public.apply_publish(public.save_draft('case_study', '55000000-0000-4000-8000-000000000301', '{}', 'delete'))$$,
  'a case study with a clip deletes');

reset role;
select throws_ok($$insert into public.case_studies (id, slug, title, summary, published_at, video_url)
    values (gen_random_uuid(), 'pgtap-direct', 'Direct', 'Direct.', now(), 'https://example.com/x')$$,
  '23514', null, 'the table itself refuses a link that is not a video player');
select ok(not has_function_privilege('anon', 'public._apply_catalog_v2(public.publish_queue)', 'execute'),
  'anon cannot call the previous apply step');
select ok(not has_function_privilege('authenticated', 'public._media_usage_v4(uuid)', 'execute'),
  'the previous media usage is internal');

select * from finish();
rollback;
