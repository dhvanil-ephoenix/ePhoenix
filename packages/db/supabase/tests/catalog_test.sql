-- pgTAP checks for 20261114100000_catalog.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select no_plan();

-- ── Fixtures ─────────────────────────────────────────────────────────────
insert into auth.users (id, email, aud, role) values
  ('40000000-0000-4000-8000-000000000001', 'cat-editor@local.test', 'authenticated', 'authenticated'),
  ('40000000-0000-4000-8000-000000000002', 'cat-user@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('40000000-0000-4000-8000-000000000001', 'editor');
insert into storage.objects (bucket_id, name) values ('media', '2026/11/cat-cover.png');
insert into public.media (id, path, width, height, mime, bytes, alt)
values ('40000000-0000-4000-8000-0000000000aa', '2026/11/cat-cover.png', 1600, 900, 'image/png', 1000, 'Cover');

select vault.create_secret('http://host.docker.internal:3101/api/revalidate', 'revalidate_url')
 where not exists (select 1 from vault.secrets where name = 'revalidate_url');
select vault.create_secret(repeat('s', 64), 'revalidate_secret')
 where not exists (select 1 from vault.secrets where name = 'revalidate_secret');

create temp table ids (k text primary key, v uuid) on commit drop;
insert into ids values
  ('cat', '40000000-0000-4000-8000-000000000101'),
  ('svc', '40000000-0000-4000-8000-000000000102'),
  ('ind', '40000000-0000-4000-8000-000000000103'),
  ('cs',  '40000000-0000-4000-8000-000000000104'),
  ('tag', '40000000-0000-4000-8000-000000000105'),
  ('post', '40000000-0000-4000-8000-000000000106'),
  ('hidden', '40000000-0000-4000-8000-000000000107');
grant select on ids to anon, authenticated;

select is(public._is_rich_text('{"nope": true}'::jsonb), false, 'rich-text check returns false, not null, without a root');

create or replace function pg_temp.pub(t text, k uuid, p jsonb) returns void language sql as $$
  select public.apply_publish(public.save_draft(t, k::text, p));
$$;

-- Non-admins cannot write.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "40000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok($$select public.save_draft('service_category', '40000000-0000-4000-8000-000000000101', '{"slug": "x", "name": "X"}')$$,
  null, null, 'a non-admin cannot save catalogue drafts');

-- ── Admin publishes the catalogue ───────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "40000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);

select lives_ok($$select pg_temp.pub('service_category', (select v from ids where k = 'cat'),
  '{"slug": "pgtap-ai-generative", "name": "AI & Generative Solutions", "description": null, "sort": 1}')$$,
  'a category publishes');
select lives_ok($$select pg_temp.pub('industry', (select v from ids where k = 'ind'),
  '{"slug": "pgtap-healthcare", "name": "Healthcare", "summary": "Clinical platforms.", "sections": []}')$$,
  'an industry publishes');
select lives_ok($$select pg_temp.pub('service', (select v from ids where k = 'svc'), jsonb_build_object(
  'slug', 'pgtap-generative-ai-development', 'category_id', (select v from ids where k = 'cat'),
  'title', 'Generative AI Development', 'summary', 'Production GenAI.',
  'industry_ids', jsonb_build_array((select v from ids where k = 'ind')),
  'seo', '{"title": "GenAI", "description": null, "og_image_media_id": null, "noindex": false}'::jsonb,
  'sections', '[{"id": "40000000-0000-4000-8000-000000000201", "type": "case_studies", "hidden": false,
                 "data": {"heading": "Work", "intro": null, "caseStudyIds": [], "limit": 3}},
                {"id": "40000000-0000-4000-8000-000000000202", "type": "quote", "hidden": false,
                 "data": {"quote": "Ship it.", "attribution": null}}]'::jsonb))$$,
  'a service with a case_studies block and a base block publishes');
select lives_ok($$select pg_temp.pub('case_study', (select v from ids where k = 'cs'), jsonb_build_object(
  'slug', 'pgtap-mdlink-healthcare', 'title', 'MDLink', 'client_name', 'MDLink', 'summary', 'Telemedicine.',
  'cover_media_id', '40000000-0000-4000-8000-0000000000aa',
  'facts', '{"duration": "6 months", "industry": "Healthcare", "services": null, "technologies": ["Next.js", "AWS"]}'::jsonb,
  'service_ids', jsonb_build_array((select v from ids where k = 'svc')), 'industry_ids', '[]'::jsonb, 'sections', '[]'::jsonb))$$,
  'a case study publishes');
select lives_ok($$select pg_temp.pub('tag', (select v from ids where k = 'tag'), '{"slug": "pgtap-ai", "name": "AI"}')$$,
  'a tag publishes');
select lives_ok($$select pg_temp.pub('post', (select v from ids where k = 'post'), jsonb_build_object(
  'slug', 'pgtap-agentic-ai', 'title', 'Agentic AI', 'excerpt', 'What leaders need to know.', 'author_id', null,
  'body', jsonb_build_object('root', jsonb_build_object('type', 'root', 'children', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'children', jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', repeat('word ', 450))))))),
  'tag_ids', jsonb_build_array((select v from ids where k = 'tag')), 'service_ids', '[]'::jsonb,
  'industry_ids', '[]'::jsonb, 'published_at', '2026-10-01T00:00:00Z'))$$,
  'a post publishes');
select lives_ok($$select pg_temp.pub('industry', (select v from ids where k = 'hidden'),
  '{"slug": "pgtap-draft-industry", "name": "Hidden", "summary": "Not live.", "published": false}')$$,
  'an unpublished industry saves');

select is((select reading_minutes from public.posts where slug = 'pgtap-agentic-ai'), 3, 'reading time is computed from the body');
select is((select facts -> 'technologies' from public.case_studies where slug = 'pgtap-mdlink-healthcare'),
  '["Next.js", "AWS"]'::jsonb, 'case study facts are stored');
select ok((select (select v from ids where k = 'ind') = any(industry_ids) from public.services where slug = 'pgtap-generative-ai-development'),
  'service relations are stored');
select is((select count(*)::int from public.media_usage('40000000-0000-4000-8000-0000000000aa') where entity_type = 'case_study'), 1,
  'media usage covers case study covers');

-- ── Validation ───────────────────────────────────────────────────────────
select throws_ok($$select public.save_draft('service', '40000000-0000-4000-8000-000000000301', jsonb_build_object(
  'slug', 'Bad Slug', 'category_id', (select v from ids where k = 'cat'), 'title', 'T', 'summary', 'S'))$$,
  'P0422', null, 'slugs must be lower-case hyphenated words');
select throws_ok($$select public.save_draft('service', '40000000-0000-4000-8000-000000000301', jsonb_build_object(
  'slug', 'pgtap-generative-ai-development', 'category_id', (select v from ids where k = 'cat'), 'title', 'T', 'summary', 'S'))$$,
  'P0409', null, 'slugs are unique');
select throws_ok($$select public.save_draft('service', '40000000-0000-4000-8000-000000000301',
  '{"slug": "x", "category_id": "40000000-0000-4000-8000-000000000999", "title": "T", "summary": "S"}')$$,
  'P0422', null, 'a service needs an existing category');
select throws_ok($$select public.save_draft('post', '40000000-0000-4000-8000-000000000301',
  '{"slug": "p", "title": "T", "excerpt": "E", "body": {"nope": true}}')$$,
  'P0422', null, 'a post body must be rich text');
select throws_ok($$select public.save_draft('industry', '40000000-0000-4000-8000-000000000301',
  '{"slug": "i", "name": "N", "summary": "S", "sections": [{"id": "40000000-0000-4000-8000-000000000401",
    "type": "collection_grid", "hidden": false, "data": {"heading": null, "intro": null, "collection": "users",
    "groupByCategory": false, "limit": null}}]}')$$,
  'P0422', null, 'collection_grid only lists known collections');
select throws_ok($$select public.save_draft('industry', '40000000-0000-4000-8000-000000000301',
  '{"slug": "i", "name": "N", "summary": "S", "sections": [{"id": "40000000-0000-4000-8000-000000000401",
    "type": "rich_text", "hidden": false, "data": {"body": {"root": {"type": "root", "children": [{"type": "paragraph",
    "children": [{"type": "link", "url": "javascript:alert(1)", "children": []}]}]}}}}]}')$$,
  'P0422', null, 'base block validation (unsafe links) still applies');
select throws_ok($$select public.save_draft('case_study', '40000000-0000-4000-8000-000000000301',
  '{"slug": "c", "title": "T", "summary": "S", "facts": {"technologies": [1]}}')$$,
  'P0422', null, 'technologies are names');

-- ── Slug change: redirect + tags ─────────────────────────────────────────
select lives_ok($$select pg_temp.pub('service', (select v from ids where k = 'svc'), jsonb_build_object(
  'slug', 'pgtap-genai-development', 'category_id', (select v from ids where k = 'cat'),
  'title', 'Generative AI Development', 'summary', 'Production GenAI.', 'sections', '[]'::jsonb))$$,
  'a service slug can change');
select is((select target_path from public.redirects where source_path = '/services/pgtap-generative-ai-development'),
  '/services/pgtap-genai-development', 'the old service URL redirects to the new one');
select ok((select convert_from(body, 'utf8') like '%service:pgtap-generative-ai-development%' and convert_from(body, 'utf8') like '%service:pgtap-genai-development%'
             from net.http_request_queue order by id desc limit 1),
  'both the old and the new service tags are revalidated');

-- ── Public read ──────────────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select is((select count(*)::int from public.industries where slug = 'pgtap-draft-industry'), 0, 'anon does not see an unpublished industry');
select is((select count(*)::int from public.industries where slug = 'pgtap-healthcare'), 1, 'anon sees a published industry');
select is((select count(*)::int from public.posts where slug = 'pgtap-agentic-ai'), 1, 'anon sees a published post');
select throws_ok($$insert into public.tags (id, slug, name) values (gen_random_uuid(), 'x', 'X')$$,
  '42501', null, 'anon cannot write the catalogue');

-- ── Delete ───────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "40000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok($$select public.apply_publish(public.save_draft('tag', (select v from ids where k = 'tag')::text, '{}', 'delete'))$$,
  'a tag can be deleted');
select is((select count(*)::int from public.tags where slug = 'pgtap-ai'), 0, 'the tag is gone');
select throws_ok($$select pg_temp.pub('service_category', (select v from ids where k = 'cat'), '{"slug": "pgtap-ai-generative", "name": "AI"}');
                   select public.apply_publish(public.save_draft('service_category', (select v from ids where k = 'cat')::text, '{}', 'delete'))$$,
  '23503', null, 'a category in use cannot be deleted');

select * from finish();
rollback;
