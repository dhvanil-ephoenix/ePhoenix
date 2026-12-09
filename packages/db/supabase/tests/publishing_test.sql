-- pgTAP checks for 20261112100000_publishing.sql. Run with `pnpm db:test`.
-- Self-contained: creates its own users, settings and media inside the
-- transaction and rolls everything back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

-- ── Fixtures (table owner) ───────────────────────────────────────────────
insert into auth.users (id, email, aud, role) values
  ('20000000-0000-4000-8000-000000000001', 'p-owner@local.test', 'authenticated', 'authenticated'),
  ('20000000-0000-4000-8000-000000000002', 'p-editor@local.test', 'authenticated', 'authenticated'),
  ('20000000-0000-4000-8000-000000000003', 'p-user@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values
  ('20000000-0000-4000-8000-000000000001', 'owner'),
  ('20000000-0000-4000-8000-000000000002', 'editor');

insert into public.site_settings (id, name) values (1, 'Before') on conflict (id) do update set name = 'Before';
delete from public.admins where user_id not in (
  '20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002');

-- A valid settings payload, reused below.
create temp table fx (k text primary key, v jsonb) on commit drop;
insert into fx values ('settings', '{
  "name": "After",
  "tagline": "Tag",
  "description": null,
  "contact": {"phones": ["+91 99999 99999"], "emails": {"sales": "s@example.com", "careers": null},
              "address": {"street": "1 Example Rd", "locality": "Ahmedabad", "region": "Gujarat",
                          "postal_code": "380015", "country": "IN", "formatted": "1 Example Rd, Ahmedabad, Gujarat 380015, India"}},
  "socials": [{"platform": "linkedin", "url": "https://www.linkedin.com/company/example"}],
  "seo": {"title_template": "%s | {name}", "default_description": null, "twitter_handle": null},
  "theme": {"primary": "#0d99ff", "secondary": "#085c99", "dark": "#1e1d28", "tint": "#f3faff"},
  "logo_media_id": null,
  "og_image_media_id": null
}');
insert into fx values ('footer', '{
  "tagline": null, "columns": [{"title": "Company", "links": [{"label": "About", "href": "/about"}]}],
  "legal": [], "showContact": true, "showSocials": true, "copyright": "© {year} {name}"
}');
grant select on fx to authenticated, anon;

-- Vault secrets so publishes enqueue a revalidation request.
select vault.create_secret('http://host.docker.internal:3101/api/revalidate', 'revalidate_url')
 where not exists (select 1 from vault.secrets where name = 'revalidate_url');
select vault.create_secret(repeat('s', 64), 'revalidate_secret')
 where not exists (select 1 from vault.secrets where name = 'revalidate_secret');

-- ── Public read / no public writes ───────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select lives_ok($$select count(*) from public.globals$$, 'anon reads globals');
select lives_ok($$select count(*) from public.media$$, 'anon reads media');
select lives_ok($$select count(*) from public.redirects$$, 'anon reads redirects');
select throws_ok($$select count(*) from public.publish_queue$$, '42501', null, 'anon cannot read the queue');
select throws_ok($$select count(*) from public.revisions$$, '42501', null, 'anon cannot read revisions');
select throws_ok($$select count(*) from public.preview_tokens$$, '42501', null, 'anon cannot read preview tokens');
select throws_ok($$insert into public.globals (key, data) values ('footer', '{}')$$, '42501', null, 'anon cannot write globals');
select throws_ok($$insert into public.redirects (source_path, target_path) values ('/a', '/b')$$, '42501', null, 'anon cannot write redirects');
select throws_ok($$select public.save_draft('global', 'footer', '{}'::jsonb)$$, '42501', null, 'anon cannot save drafts');
select is(public.is_owner(), false, 'is_owner() is false for anon');

-- ── Signed in, not an admin ──────────────────────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);

select throws_ok($$select public.save_draft('global', 'footer', (select v from fx where k = 'footer'))$$,
  '42501', null, 'a non-admin cannot save drafts');
select throws_ok($$update public.globals set data = '{}'$$, '42501', null, 'a non-admin cannot write globals');
select throws_ok($$delete from public.media$$, '42501', null, 'a non-admin cannot delete media rows');
select throws_ok($$select public.upsert_vault_secret('revalidate_url', 'x')$$, '42501', null,
  'only the service role writes Vault secrets');
select is((select count(*)::int from public.publish_queue), 0, 'a non-admin sees no queue rows');

-- ── Editor: drafts and publishing ────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);

select is(public.is_owner(), false, 'is_owner() is false for an editor');
select is(public.is_admin(), true, 'an editor is an admin');

create temp table ids (k text primary key, id uuid) on commit drop;
grant all on ids to authenticated, anon;

insert into ids select 'settings', public.save_draft('site_settings', 'singleton', (select v from fx where k = 'settings'), 'upsert', 'Site settings');
select is(
  public.save_draft('site_settings', 'singleton', (select v from fx where k = 'settings') || '{"name": "After 2"}', 'upsert', 'Site settings'),
  (select id from ids where k = 'settings'),
  'saving again updates the one open draft'
);
select is((select name from public.site_settings), 'Before', 'a draft does not touch the live row');

select throws_ok(
  $$select public.save_draft('global', 'footer', (select v from fx where k = 'footer') || '{"legal": [{"label": "x", "href": "javascript:alert(1)"}]}')$$,
  'P0422', null, 'an unsafe link is refused at save time');
select throws_ok(
  $$select public.save_draft('site_settings', 'singleton', jsonb_set((select v from fx where k = 'settings'), '{theme,tint}', '"white"'))$$,
  'P0422', null, 'a bad theme colour is refused');
select throws_ok(
  $$select public.save_draft('site_settings', 'singleton', jsonb_set((select v from fx where k = 'settings'), '{contact,address}', '"1 Example Rd"'))$$,
  'P0422', null, 'the address must be structured');
select throws_ok(
  $$select public.save_draft('site_settings', 'singleton', jsonb_set((select v from fx where k = 'settings'), '{contact,address,country}', '"India"'))$$,
  'P0422', null, 'the country is a two-letter code');
select throws_ok(
  $$select public.save_draft('global', 'pages', '{}'::jsonb)$$,
  'P0422', null, 'an unknown global is refused');
select throws_ok(
  $$select public.save_draft('redirect', '/old', '{"target_path": "https://evil.example", "status": 301}')$$,
  'P0422', null, 'a redirect must point at a site path');

select lives_ok($$select public.apply_publish((select id from ids where k = 'settings'))$$, 'an editor publishes');
select is((select name from public.site_settings), 'After 2', 'publishing writes the live row');
select is((select status from public.publish_queue where id = (select id from ids where k = 'settings')), 'published', 'the item is marked published');
select is(
  (select count(*)::int from public.revisions where queue_id = (select id from ids where k = 'settings') and event = 'published'),
  1, 'publishing records a revision');
select throws_ok($$select public.apply_publish((select id from ids where k = 'settings'))$$, 'P0409', null,
  'an item publishes only once');

reset role;
select ok(
  exists (
    select 1 from net.http_request_queue r
     where r.url = 'http://host.docker.internal:3101/api/revalidate'
       and convert_from(r.body, 'utf8')::jsonb = '{"tags": ["site-settings"]}'::jsonb
  ),
  'publishing asks the site to revalidate "site-settings"');
set local role authenticated;

insert into ids select 'footer', public.save_draft('global', 'footer', (select v from fx where k = 'footer'), 'upsert', 'Footer');
select lives_ok($$select public.apply_publish((select id from ids where k = 'footer'))$$, 'a global publishes');
select is((select data ->> 'copyright' from public.globals where key = 'footer'), '© {year} {name}', 'the global is live');
reset role;
select ok(
  exists (select 1 from net.http_request_queue r where convert_from(r.body, 'utf8')::jsonb = '{"tags": ["global:footer"]}'::jsonb),
  'a global publish revalidates "global:<key>"');
set local role authenticated;

-- Redirect upsert then delete through the queue.
select lives_ok($$select public.apply_publish(public.save_draft('redirect', '/old-page', '{"target_path": "/new-page", "status": 308}'))$$,
  'a redirect publishes');
select is((select status::int from public.redirects where source_path = '/old-page'), 308, 'the redirect is live');
select lives_ok($$select public.apply_publish(public.save_draft('redirect', '/old-page', '{}'::jsonb, 'delete'))$$,
  'a redirect delete publishes');
select is((select count(*)::int from public.redirects where source_path = '/old-page'), 0, 'the redirect is gone');

-- ── Restore ──────────────────────────────────────────────────────────────
insert into ids select 'restored', public.restore_revision(
  (select id from public.revisions where queue_id = (select id from ids where k = 'settings') and event = 'published'));
select is(
  (select payload ->> 'name' from public.publish_queue where id = (select id from ids where k = 'restored')),
  'After 2', 'restore creates a draft with the revision payload');
select is(
  (select status from public.publish_queue where id = (select id from ids where k = 'restored')),
  'draft', 'the restored copy is a draft, not live');

-- ── Scheduling ───────────────────────────────────────────────────────────
select throws_ok($$select public.schedule_publish((select id from ids where k = 'restored'), now())$$,
  'P0422', null, 'a schedule must be in the future');
select lives_ok($$select public.schedule_publish((select id from ids where k = 'restored'), now() + interval '2 hours')$$,
  'a draft can be scheduled');
select is((select status from public.publish_queue where id = (select id from ids where k = 'restored')), 'scheduled', 'the item is scheduled');
reset role;
select is(
  (select count(*)::int from cron.job where jobname = 'publish-' || (select id from ids where k = 'restored')),
  1, 'scheduling creates one pg_cron job for the item');
select is(
  (select command from cron.job where jobname = 'publish-' || (select id from ids where k = 'restored')),
  format('select public._run_scheduled(%L::uuid)', (select id from ids where k = 'restored')),
  'the job publishes exactly that item');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);

select lives_ok($$select public.unschedule_publish((select id from ids where k = 'restored'))$$, 'a schedule can be cancelled');
select is((select status from public.publish_queue where id = (select id from ids where k = 'restored')), 'draft', 'unscheduling returns it to draft');
reset role;
select is(
  (select count(*)::int from cron.job where jobname = 'publish-' || (select id from ids where k = 'restored')),
  0, 'unscheduling removes the job');

-- The job body as pg_cron runs it (as the table owner, no session).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select public.schedule_publish((select id from ids where k = 'restored'), now() + interval '2 hours');
reset role;
select set_config('request.jwt.claims', '', true);
select lives_ok($$select public._run_scheduled((select id from ids where k = 'restored'))$$, 'the scheduled job runs');
select is((select status from public.publish_queue where id = (select id from ids where k = 'restored')), 'published', 'the scheduled item is published');
select is((select via from public.revisions where queue_id = (select id from ids where k = 'restored') and event = 'published'), 'schedule', 'its revision says it came from the schedule');
select is(
  (select count(*)::int from cron.job where jobname = 'publish-' || (select id from ids where k = 'restored')),
  0, 'the job removed itself');

-- ── Preview ──────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);

insert into ids select 'preview', public.save_draft('global', 'footer', (select v from fx where k = 'footer') || '{"copyright": "Preview"}', 'upsert', 'Footer');
insert into ids select 'other', public.save_draft('global', 'header_nav', '{"items": [], "cta": null}', 'upsert', 'Header');
create temp table tok (t text) on commit drop;
grant all on tok to authenticated, anon;
insert into tok select public.create_preview_token((select id from ids where k = 'preview'));
select matches((select t from tok), '^[0-9a-f]{64}$', 'a preview token is 64 hex characters');
reset role;
select is(
  (select count(*)::int from public.preview_tokens where token_hash = (select t from tok)),
  0, 'the raw token is never stored');

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select is(
  (select array_agg(entity_key) from public.preview_drafts((select t from tok))),
  array['footer'], 'preview_drafts returns only the draft the token was made for');
select is(
  (select payload ->> 'copyright' from public.preview_drafts((select t from tok))),
  'Preview', 'the preview shows the draft payload');
select is((select count(*)::int from public.preview_drafts(repeat('0', 64))), 0, 'an unknown token returns nothing');
select is((select count(*)::int from public.preview_drafts('not-a-token')), 0, 'a malformed token returns nothing');
select throws_ok($$select public.create_preview_token((select id from ids where k = 'other'))$$, '42501', null,
  'anon cannot mint preview tokens');

reset role;
update public.preview_tokens set expires_at = now() - interval '1 second';
set local role anon;
select is((select count(*)::int from public.preview_drafts((select t from tok))), 0, 'an expired token returns nothing');

-- ── Discard ──────────────────────────────────────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select lives_ok($$select public.discard_draft((select id from ids where k = 'other'))$$, 'a draft can be discarded');
select is((select status from public.publish_queue where id = (select id from ids where k = 'other')), 'discarded', 'the draft is discarded');
select throws_ok($$select public.apply_publish((select id from ids where k = 'other'))$$, 'P0409', null, 'a discarded draft cannot be published');

-- ── Redirect helper ──────────────────────────────────────────────────────
reset role;
select public.record_redirect('/a', '/b');
select public.record_redirect('/b', '/c');
select is((select target_path from public.redirects where source_path = '/a'), '/c', 'record_redirect keeps the map chain-free');
select is((select target_path from public.redirects where source_path = '/b'), '/c', 'the new move is recorded');
select public.record_redirect('/c', '/a');
select is((select count(*)::int from public.redirects where source_path = '/a'), 0, 'a redirect that would shadow the new path is removed');
select throws_ok($$select public.record_redirect('/x', 'https://evil.example')$$, 'P0422', null, 'record_redirect takes site paths only');
set local role authenticated;
select throws_ok($$select public.record_redirect('/x', '/y')$$, '42501', null, 'record_redirect is not callable through the API');

-- ── Media ────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok($$select public.register_media('2026/11/missing.png', 10, 10, 'image/png', 100, 'Alt')$$, 'P0422', null,
  'a file must be uploaded before it is registered');
reset role;
insert into storage.objects (bucket_id, name) values ('media', '2026/11/logo.png');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok($$select public.register_media('2026/11/logo.png', 10, 10, 'image/png', 100, '  ')$$, '23514', null,
  'alt text is required');
insert into ids select 'media', public.register_media('2026/11/logo.png', 120, 40, 'image/png', 2048, 'Company logo');
select is((select width from public.media where id = (select id from ids where k = 'media')), 120, 'the media row records its dimensions');

select lives_ok(
  $$select public.apply_publish(public.save_draft('site_settings', 'singleton',
      jsonb_set((select v from fx where k = 'settings'), '{logo_media_id}', to_jsonb((select id from ids where k = 'media')::text))))$$,
  'a logo can be published');
select is(
  (select array_agg(label) from public.media_usage((select id from ids where k = 'media'))),
  array['Settings: logo'], 'media_usage shows where an item is used');
select throws_ok($$select public.delete_media((select id from ids where k = 'media'))$$, 'P0409', null,
  'media in use cannot be deleted');
select lives_ok(
  $$select public.apply_publish(public.save_draft('site_settings', 'singleton', (select v from fx where k = 'settings')))$$,
  'the logo is removed again');
select is(public.delete_media((select id from ids where k = 'media')), '2026/11/logo.png', 'unused media is deleted and returns its path');

-- ── Users and roles ──────────────────────────────────────────────────────
select throws_ok($$select * from public.list_admins()$$, '42501', null, 'an editor cannot list admins');
select throws_ok($$select public.set_admin_role('20000000-0000-4000-8000-000000000003', 'editor')$$, '42501', null,
  'an editor cannot grant roles');

select set_config('request.jwt.claims', '{"sub": "20000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.is_owner(), true, 'is_owner() is true for the owner');
select is((select count(*)::int from public.list_admins()), 2, 'the owner lists every admin');
select lives_ok($$select public.set_admin_role('20000000-0000-4000-8000-000000000003', 'editor')$$, 'the owner grants a role');
select is((select role from public.list_admins() where user_id = '20000000-0000-4000-8000-000000000003'), 'editor', 'the new admin is an editor');
select throws_ok($$select public.set_admin_role('20000000-0000-4000-8000-000000000001', 'editor')$$, 'P0409', null,
  'the last owner cannot be demoted');
select throws_ok($$select public.remove_admin('20000000-0000-4000-8000-000000000001')$$, 'P0409', null,
  'the last owner cannot be removed');
select throws_ok($$select public.set_admin_role('20000000-0000-4000-8000-000000000003', 'admin')$$, 'P0422', null,
  'roles are owner or editor');
select is(public.set_admin_role_by_email('P-USER@local.test', 'owner'), '20000000-0000-4000-8000-000000000003'::uuid,
  'the owner grants a role by email (case-insensitive)');
select throws_ok($$select public.set_admin_role_by_email('nobody@local.test', 'editor')$$, 'P0404', null,
  'an unknown email is reported');
select lives_ok($$select public.set_admin_role('20000000-0000-4000-8000-000000000003', 'editor')$$, 'a second owner can be demoted');
select lives_ok($$select public.remove_admin('20000000-0000-4000-8000-000000000003')$$, 'the owner removes an admin');
select is((select count(*)::int from public.list_admins()), 2, 'the removed admin is gone');

select * from finish();
rollback;
