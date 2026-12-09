-- pgTAP checks for 20261207100000_media_video.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('54000000-0000-4000-8000-000000000001', 'video-owner@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('54000000-0000-4000-8000-000000000001', 'owner');
insert into storage.objects (bucket_id, name) values
  ('media', '2026/12/video-clip.mp4'), ('media', '2026/12/video-still.png'), ('media', '2026/12/video-new.webm');
insert into public.media (id, path, width, height, mime, bytes, alt) values
  ('54000000-0000-4000-8000-0000000000a1', '2026/12/video-clip.mp4', 1920, 1080, 'video/mp4', 20000000, 'Clip'),
  ('54000000-0000-4000-8000-0000000000a2', '2026/12/video-still.png', 1600, 900, 'image/png', 1000, 'Still');

-- ── The library takes short videos ───────────────────────────────────────
select lives_ok($$insert into public.media (path, width, height, mime, bytes, alt)
    values ('2026/12/video-b.webm', 1280, 720, 'video/webm', 26214400, 'Clip')$$,
  'a WebM video up to 25 MB is accepted');
select throws_ok($$insert into public.media (path, width, height, mime, bytes, alt)
    values ('2026/12/video-c.mp4', 1280, 720, 'video/mp4', 26214401, 'Clip')$$,
  '23514', null, 'a video over 25 MB is refused');
select throws_ok($$insert into public.media (path, width, height, mime, bytes, alt)
    values ('2026/12/video-d.png', 10, 10, 'image/png', 10485761, 'Big')$$,
  '23514', null, 'an image over 10 MB is still refused');
select throws_ok($$insert into public.media (path, width, height, mime, bytes, alt)
    values ('2026/12/video-e.mov', 10, 10, 'video/quicktime', 10, 'Mov')$$,
  '23514', null, 'other video types are refused');
select is((select file_size_limit::bigint from storage.buckets where id = 'media'), 26214400::bigint,
  'the media bucket takes 25 MB files');
select ok((select 'video/mp4' = any(allowed_mime_types) and 'video/webm' = any(allowed_mime_types)
             from storage.buckets where id = 'media-archive'),
  'the archive bucket takes videos, so a deleted video can be restored');

-- ── Image fields take images; video fields take videos ───────────────────
select lives_ok($$select public._check_media('{"m": "54000000-0000-4000-8000-0000000000a2"}', 'm', true, 'Photo')$$,
  'an image field takes an image');
select throws_ok($$select public._check_media('{"m": "54000000-0000-4000-8000-0000000000a1"}', 'm', true, 'Photo')$$,
  'P0422', 'Photo must be an image, not a video.', 'an image field refuses a video');
select throws_ok($$select public._check_media('{"m": "54000000-0000-4000-8000-0000000000ff"}', 'm', true, 'Photo')$$,
  'P0422', 'Photo is not in the media library.', 'an unknown id is still refused');
select lives_ok($$select public._check_video('{"v": "54000000-0000-4000-8000-0000000000a1"}', 'v', true, 'Clip')$$,
  'a video field takes a video');
select throws_ok($$select public._check_video('{"v": "54000000-0000-4000-8000-0000000000a2"}', 'v', true, 'Clip')$$,
  'P0422', 'Clip must be a video, not an image.', 'a video field refuses an image');
select lives_ok($$select public._check_video('{"v": null}', 'v', false, 'Clip')$$,
  'an optional video field may be empty');
select throws_ok($$select public._validate_sections(jsonb_build_array(jsonb_build_object(
    'id', '54000000-0000-4000-8000-0000000000b1', 'type', 'hero', 'hidden', false,
    'data', jsonb_build_object('headline', 'Video hero', 'image', '54000000-0000-4000-8000-0000000000a1'))))$$,
  'P0422', null, 'a block photo cannot be a video');

-- ── Site settings and versions ───────────────────────────────────────────
create temp table st on commit drop as select public._live_payload('site_settings', 'singleton') as v;
grant select on st to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "54000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);

select throws_ok($$select public.save_draft('site_settings', 'singleton', (select v from st) || '{"og_image_media_id": "54000000-0000-4000-8000-0000000000a1"}')$$,
  'P0422', 'The share image must be an image, not a video.', 'the share image cannot be a video');
select throws_ok($$select public.save_draft('site_settings', 'singleton', (select v from st) || '{"logo_media_id": "54000000-0000-4000-8000-0000000000a1"}')$$,
  'P0422', 'The logo must be an image, not a video.', 'the logo cannot be a video');

select lives_ok($$select public.register_media('2026/12/video-new.webm', 1280, 720, 'video/webm', 5000000, 'Team at work')$$,
  'an admin registers a video');
reset role;
select is((select label from public.revisions r join public.media m on m.id::text = r.entity_key
            where m.path = '2026/12/video-new.webm' order by r.seq desc limit 1),
  'Video: Team at work', 'its version is labelled as a video');

select ok(not has_function_privilege('anon', 'public._check_video(jsonb, text, boolean, text)', 'execute'),
  'the video check is internal');
select ok(not has_function_privilege('authenticated', 'public._validate_payload_v7(text, text, text, jsonb)', 'execute'),
  'the previous payload check is internal');

select * from finish();
rollback;
