-- pgTAP checks for 20261113100000_pages_collections.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

-- ── Fixtures ─────────────────────────────────────────────────────────────
insert into auth.users (id, email, aud, role) values
  ('30000000-0000-4000-8000-000000000001', 'pc-editor@local.test', 'authenticated', 'authenticated'),
  ('30000000-0000-4000-8000-000000000002', 'pc-user@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('30000000-0000-4000-8000-000000000001', 'editor');
insert into storage.objects (bucket_id, name) values ('media', '2026/11/pc-hero.png');
insert into public.media (id, path, width, height, mime, bytes, alt)
values ('30000000-0000-4000-8000-0000000000aa', '2026/11/pc-hero.png', 1600, 900, 'image/png', 1000, 'Hero');

select vault.create_secret('http://host.docker.internal:3101/api/revalidate', 'revalidate_url')
 where not exists (select 1 from vault.secrets where name = 'revalidate_url');
select vault.create_secret(repeat('s', 64), 'revalidate_secret')
 where not exists (select 1 from vault.secrets where name = 'revalidate_secret');

create temp table fx (k text primary key, v jsonb) on commit drop;
insert into fx values
  ('page', '{
    "path": "/pgtap-about",
    "title": "About",
    "seo": {"title": null, "description": "Who we are", "og_image_media_id": null, "noindex": false},
    "sections": [
      {"id": "30000000-0000-4000-8000-000000000101", "type": "hero", "hidden": false, "data": {
        "eyebrow": null, "headline": "Software that ships", "highlight": "ships", "subline": null,
        "primaryCta": {"label": "Contact", "href": "/contact"}, "secondaryCta": null,
        "image": "30000000-0000-4000-8000-0000000000aa", "focal": null, "messages": ["Fast"], "proof": []}},
      {"id": "30000000-0000-4000-8000-000000000102", "type": "quote", "hidden": true, "data": {
        "quote": "Engineers, not salespeople.", "attribution": null}},
      {"id": "30000000-0000-4000-8000-000000000103", "type": "rich_text", "hidden": false, "data": {
        "body": {"root": {"type": "root", "children": [{"type": "paragraph", "children": [
          {"type": "link", "url": "/services", "children": [{"type": "text", "text": "Services"}]}]}]}}}}
    ]
  }'),
  ('faq', '{"question": "Do you sign NDAs?", "answer": "Yes.", "sort": 1, "published": true}'),
  ('client', '{"name": "Acme", "logo_media_id": "30000000-0000-4000-8000-0000000000aa", "url": "https://acme.example", "sort": 0, "published": true}'),
  ('stat', '{"value": "150+", "label": "Projects", "sort": 0, "published": false}'),
  ('author', '{"slug": "team", "name": "The team", "bio": null, "avatar_media_id": null, "same_as": ["https://github.com/example"], "published": true}');
grant select on fx to authenticated, anon;

create temp table ids (k text primary key, id uuid) on commit drop;
grant all on ids to authenticated, anon;

-- ── Grants and RLS ───────────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select lives_ok($$select count(*) from public.pages$$, 'anon reads pages');
select throws_ok($$insert into public.pages (id, path, title) values (gen_random_uuid(), '/x', 'X')$$, '42501', null,
  'anon cannot write pages');
select throws_ok($$insert into public.faqs (id, question, answer) values (gen_random_uuid(), 'q', 'a')$$, '42501', null,
  'anon cannot write faqs');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "30000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok($$select public.save_draft('page', '30000000-0000-4000-8000-000000000201', (select v from fx where k = 'page'))$$,
  '42501', null, 'a non-admin cannot save page drafts');
select throws_ok($$update public.stats set label = 'x'$$, '42501', null, 'a non-admin cannot write stats');

-- ── Editor: page drafts ──────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);

select throws_ok($$select public.save_draft('page', '/pgtap-about', (select v from fx where k = 'page'))$$, 'P0422', null,
  'a page draft is keyed by its uuid');
select throws_ok($$select public.save_draft('page', '30000000-0000-4000-8000-000000000201',
    jsonb_set((select v from fx where k = 'page'), '{path}', '"/About/"'))$$, 'P0422', null, 'the path is checked');
select throws_ok($$select public.save_draft('page', '30000000-0000-4000-8000-000000000201',
    jsonb_set((select v from fx where k = 'page'), '{sections,0,type}', '"carousel"'))$$, 'P0422', null,
  'an unknown section type is refused');
select throws_ok($$select public.save_draft('page', '30000000-0000-4000-8000-000000000201',
    jsonb_set((select v from fx where k = 'page'), '{sections,0,data,highlight}', '"Nope"'))$$, 'P0422', null,
  'a hero highlight must be part of the headline');
select throws_ok($$select public.save_draft('page', '30000000-0000-4000-8000-000000000201',
    jsonb_set((select v from fx where k = 'page'), '{sections,0,data,image}', '"30000000-0000-4000-8000-0000000000ff"'))$$,
  'P0422', null, 'a hero image must be in the media library');
select throws_ok($$select public.save_draft('page', '30000000-0000-4000-8000-000000000201',
    jsonb_set((select v from fx where k = 'page'), '{sections,2,data,body,root,children,0,children,0,url}', '"javascript:alert(1)"'))$$,
  'P0422', null, 'an unsafe rich-text link is refused');
select throws_ok($$select public.save_draft('page', '30000000-0000-4000-8000-000000000201',
    jsonb_set((select v from fx where k = 'page'), '{sections,1,id}', '"30000000-0000-4000-8000-000000000101"'))$$,
  'P0422', null, 'section ids are unique');
select throws_ok($$select public.save_draft('page', '30000000-0000-4000-8000-000000000201',
    jsonb_set((select v from fx where k = 'page'), '{sections}',
      '[{"id": "30000000-0000-4000-8000-000000000109", "type": "faq", "hidden": false, "data": {"heading": null, "intro": null, "faqIds": []}}]'))$$,
  'P0422', null, 'an FAQ block lists at least one question');

insert into ids select 'page', public.save_draft('page', '30000000-0000-4000-8000-000000000201', (select v from fx where k = 'page'), 'upsert', 'Page: About');
select is((select count(*)::int from public.pages where id = '30000000-0000-4000-8000-000000000201'), 0, 'a page draft is not live');
select lives_ok($$select public.apply_publish((select id from ids where k = 'page'))$$, 'the page publishes');
select is((select title from public.pages where path = '/pgtap-about'), 'About', 'the page is live at its path');
select is((select jsonb_array_length(sections) from public.pages where path = '/pgtap-about'), 3, 'its sections are stored');
reset role;
select ok(exists (select 1 from net.http_request_queue r
  where convert_from(r.body, 'utf8')::jsonb -> 'tags' @> '["pages", "page:pgtap-about"]'::jsonb),
  'publishing a page revalidates "pages" and its path tag');
set local role authenticated;

-- Path change → 301 from the old path.
select lives_ok($$select public.apply_publish(public.save_draft('page', '30000000-0000-4000-8000-000000000201',
    jsonb_set((select v from fx where k = 'page'), '{path}', '"/pgtap-company/about"')))$$, 'the path changes');
select is((select target_path from public.redirects where source_path = '/pgtap-about'), '/pgtap-company/about',
  'the old path redirects to the new one');
reset role;
select ok(exists (select 1 from net.http_request_queue r
  where convert_from(r.body, 'utf8')::jsonb -> 'tags' @> '["page:pgtap-company:about", "page:pgtap-about"]'::jsonb),
  'both the new and the old path tags are revalidated');
set local role authenticated;

-- Another page can't take a used path; a page at a redirected path wins.
select throws_ok($$select public.save_draft('page', '30000000-0000-4000-8000-000000000202',
    jsonb_set((select v from fx where k = 'page'), '{path}', '"/pgtap-company/about"'))$$, 'P0409', null,
  'two pages cannot share a path');
select lives_ok($$select public.apply_publish(public.save_draft('page', '30000000-0000-4000-8000-000000000202',
    jsonb_set(jsonb_set((select v from fx where k = 'page'), '{path}', '"/pgtap-about"'), '{sections}', '[]')))$$,
  'a new page can take a path that only redirects');
select is((select count(*)::int from public.redirects where source_path = '/pgtap-about'), 0, 'that redirect is removed');

select lives_ok($$select public.apply_publish(public.save_draft('page', '30000000-0000-4000-8000-000000000202', '{}'::jsonb, 'delete'))$$,
  'a page can be deleted');
select is((select count(*)::int from public.pages where id = '30000000-0000-4000-8000-000000000202'), 0, 'the page is gone');

-- Preview of a page draft.
insert into ids select 'page_draft', public.save_draft('page', '30000000-0000-4000-8000-000000000201',
  jsonb_set((select v from fx where k = 'page'), '{title}', '"About (draft)"'));
create temp table tok (t text) on commit drop;
grant all on tok to authenticated, anon;
insert into tok select public.create_preview_token((select id from ids where k = 'page_draft'));
set local role anon;
select is((select payload ->> 'title' from public.preview_drafts((select t from tok))), 'About (draft)',
  'a page draft can be previewed');
select is((select entity_type from public.preview_drafts((select t from tok))), 'page', 'the preview says it is a page');

-- ── Collections ──────────────────────────────────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "30000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);

select lives_ok($$select public.apply_publish(public.save_draft('faq', '30000000-0000-4000-8000-000000000301', (select v from fx where k = 'faq')))$$,
  'an FAQ publishes');
select lives_ok($$select public.apply_publish(public.save_draft('client', '30000000-0000-4000-8000-000000000302', (select v from fx where k = 'client')))$$,
  'a client publishes');
select lives_ok($$select public.apply_publish(public.save_draft('stat', '30000000-0000-4000-8000-000000000303', (select v from fx where k = 'stat')))$$,
  'a stat publishes (hidden)');
select lives_ok($$select public.apply_publish(public.save_draft('author', '30000000-0000-4000-8000-000000000304', (select v from fx where k = 'author')))$$,
  'an author publishes');
select lives_ok($$select public.apply_publish(public.save_draft('testimonial', '30000000-0000-4000-8000-000000000305',
    '{"quote": "Great work.", "author": "Ann", "rating": 5}'))$$, 'a testimonial publishes with default order and visibility');
select lives_ok($$select public.apply_publish(public.save_draft('team_member', '30000000-0000-4000-8000-000000000306',
    '{"name": "Ann", "role": "CTO", "linkedin": "https://www.linkedin.com/in/ann"}'))$$, 'a team member publishes');

select is((select published from public.testimonials where id = '30000000-0000-4000-8000-000000000305'), true,
  'published defaults to true');
select throws_ok($$select public.save_draft('faq', '30000000-0000-4000-8000-000000000307', '{"question": "Q?"}')$$,
  'P0422', null, 'an FAQ needs an answer');
select throws_ok($$select public.save_draft('stat', '30000000-0000-4000-8000-000000000307', '{"value": "1234567890123", "label": "x"}')$$,
  'P0422', null, 'a stat value is at most 12 characters');
select throws_ok($$select public.save_draft('client', '30000000-0000-4000-8000-000000000307', '{"name": "A", "logo_media_id": null}')$$,
  'P0422', null, 'a client needs a logo');
select throws_ok($$select public.save_draft('client', '30000000-0000-4000-8000-000000000307',
    '{"name": "A", "logo_media_id": "30000000-0000-4000-8000-0000000000aa", "url": "http://a.example"}')$$,
  'P0422', null, 'a client website must be https');
select throws_ok($$select public.save_draft('testimonial', '30000000-0000-4000-8000-000000000307', '{"quote": "Q", "author": "A", "rating": 7}')$$,
  'P0422', null, 'a rating is 1 to 5');
select throws_ok($$select public.save_draft('author', '30000000-0000-4000-8000-000000000307', '{"slug": "team", "name": "Other"}')$$,
  'P0409', null, 'author slugs are unique');
select throws_ok($$select public.save_draft('author', '30000000-0000-4000-8000-000000000307', '{"slug": "x", "name": "X", "same_as": ["javascript:x"]}')$$,
  'P0422', null, 'author profile links are https');
select throws_ok($$select public.save_draft('faq', '30000000-0000-4000-8000-000000000307', '{"id": "30000000-0000-4000-8000-000000000999", "question": "Q?", "answer": "A"}')$$,
  'P0422', null, 'a payload id must match the entity key');

-- Public read: published rows only.
set local role anon;
select is((select count(*)::int from public.stats where id = '30000000-0000-4000-8000-000000000303'), 0,
  'anon does not see an unpublished stat');
select is((select count(*)::int from public.faqs where id = '30000000-0000-4000-8000-000000000301'), 1,
  'anon sees a published FAQ');

-- Media usage and delete protection for collections.
reset role;
set local role authenticated;
select ok(
  (select array_agg(label) from public.media_usage('30000000-0000-4000-8000-0000000000aa')) @> array['Client: Acme', 'Page: /pgtap-company/about'],
  'media usage lists pages and clients');
select throws_ok($$select public.delete_media('30000000-0000-4000-8000-0000000000aa')$$, 'P0409', null,
  'media used by a client or a page cannot be deleted');

select lives_ok($$select public.apply_publish(public.save_draft('faq', '30000000-0000-4000-8000-000000000301', '{}'::jsonb, 'delete'))$$,
  'an FAQ can be deleted');
select is((select count(*)::int from public.faqs where id = '30000000-0000-4000-8000-000000000301'), 0, 'the FAQ is gone');
select is((select count(*)::int from public.revisions where entity_type = 'faq' and entity_key = '30000000-0000-4000-8000-000000000301' and event in ('published', 'deleted')), 2, 'both publishes (the publish and the delete) are in the history');

reset role;
select is(public._page_tag('/'), 'page:home', 'the home page tag');
select is(public._page_tag('/services/cloud'), 'page:services:cloud', 'a nested page tag');

select * from finish();
rollback;
