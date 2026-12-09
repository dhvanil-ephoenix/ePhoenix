-- pgTAP checks for 20261116100000_seo_leads_admin.sql. Run with `pnpm db:test`.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('40000000-0000-4000-8000-000000000001', 'sa-editor@local.test', 'authenticated', 'authenticated'),
  ('40000000-0000-4000-8000-000000000002', 'sa-user@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('40000000-0000-4000-8000-000000000001', 'editor');
insert into public.site_settings (id, name) values (1, 'Site') on conflict (id) do nothing;

create temp table fx (v jsonb) on commit drop;
insert into fx values ('{
  "name": "Site", "tagline": null, "description": null,
  "contact": {"phones": [], "emails": {"sales": "s@example.com", "careers": null},
              "address": {"street": null, "locality": null, "region": null, "postal_code": null, "country": "IN", "formatted": null}},
  "socials": [],
  "seo": {"title_template": "%s | {name}", "default_description": null, "twitter_handle": null,
          "google_site_verification": "abcDEF123_-xyz", "llms_intro": "About us.", "indexnow_key": "0123456789abcdef0123456789abcdef"},
  "theme": {"primary": "#0d99ff", "secondary": "#085c99", "dark": "#1e1d28", "tint": "#f3faff"},
  "analytics": {"ga4_id": "G-ABC1234", "gtm_id": "GTM-ABCD12"},
  "lead_recipient": "leads@example.com",
  "logo_media_id": null, "og_image_media_id": null
}');
grant select on fx to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "40000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);

select throws_ok($$select public.save_draft('site_settings', 'singleton', jsonb_set((select v from fx), '{analytics,ga4_id}', '"UA-1"'))$$,
  'P0422', null, 'a GA4 id must look like G-XXXX');
select throws_ok($$select public.save_draft('site_settings', 'singleton', jsonb_set((select v from fx), '{analytics,gtm_id}', '"GTM_1"'))$$,
  'P0422', null, 'a GTM id must look like GTM-XXXX');
select throws_ok($$select public.save_draft('site_settings', 'singleton', jsonb_set((select v from fx), '{seo,indexnow_key}', '"XYZ"'))$$,
  'P0422', null, 'the IndexNow key is 32 hex characters');
select throws_ok($$select public.save_draft('site_settings', 'singleton', jsonb_set((select v from fx), '{seo,google_site_verification}', '"<meta>"'))$$,
  'P0422', null, 'the verification token is a plain token');
select throws_ok($$select public.save_draft('site_settings', 'singleton', jsonb_set((select v from fx), '{lead_recipient}', '"nobody"'))$$,
  'P0422', null, 'the lead recipient is an email address');

select lives_ok($$select public.apply_publish(public.save_draft('site_settings', 'singleton', (select v from fx)))$$,
  'settings with analytics and SEO extras publish');
select is((select analytics ->> 'ga4_id' from public.site_settings), 'G-ABC1234', 'analytics are stored');
select is((select lead_recipient from public.site_settings), 'leads@example.com', 'the lead recipient is stored');
select is((select seo ->> 'indexnow_key' from public.site_settings), '0123456789abcdef0123456789abcdef', 'SEO extras are stored');

-- IndexNow: nothing outside production.
reset role;
select vault.create_secret('development', 'site_env') where not exists (select 1 from vault.secrets where name = 'site_env');
select vault.create_secret('https://www.example.com', 'site_url') where not exists (select 1 from vault.secrets where name = 'site_url');
select vault.update_secret((select id from vault.secrets where name = 'site_env'), 'development');
select vault.update_secret((select id from vault.secrets where name = 'site_url'), 'https://www.example.com');
set local role authenticated;
select public.apply_publish(public.save_draft('page', '40000000-0000-4000-8000-000000000101',
  '{"path": "/indexnow-dev", "title": "Dev", "seo": {"title": null, "description": null, "og_image_media_id": null, "noindex": false}, "sections": []}'));
reset role;
select is((select count(*)::int from net.http_request_queue where url = 'https://api.indexnow.org/indexnow'), 0,
  'no IndexNow ping outside production');

select vault.update_secret((select id from vault.secrets where name = 'site_env'), 'production');
set local role authenticated;
select public.apply_publish(public.save_draft('page', '40000000-0000-4000-8000-000000000102',
  '{"path": "/indexnow-live", "title": "Live", "seo": {"title": null, "description": null, "og_image_media_id": null, "noindex": false}, "sections": [
    {"id": "40000000-0000-4000-8000-000000000201", "type": "cta_banner", "hidden": false, "data": {"heading": "Go", "text": null,
     "cta": {"label": "Missing", "href": "/does-not-exist"}, "secondary": {"label": "Dev", "href": "/indexnow-dev"}}}]}'));
reset role;
select ok(exists (select 1 from net.http_request_queue r
  where r.url = 'https://api.indexnow.org/indexnow'
    and convert_from(r.body, 'utf8')::jsonb ->> 'host' = 'www.example.com'
    and convert_from(r.body, 'utf8')::jsonb -> 'urlList' = '["https://www.example.com/indexnow-live"]'::jsonb
    and convert_from(r.body, 'utf8')::jsonb ->> 'keyLocation' = 'https://www.example.com/0123456789abcdef0123456789abcdef.txt'),
  'publishing in production pings IndexNow with the page URL');

-- SEO reports.
set local role authenticated;
select ok('/indexnow-live' in (select path from public.seo_report('orphans')), 'an unlinked page is an orphan');
select ok('/indexnow-dev' not in (select path from public.seo_report('orphans')), 'a linked page is not an orphan');
select ok('/does-not-exist' in (select href from public.seo_report('broken')), 'a link to nowhere is reported');
select throws_ok($$select * from public.seo_report('everything')$$, 'P0422', null, 'unknown reports are refused');

select set_config('request.jwt.claims', '{"sub": "40000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok($$select * from public.seo_report('orphans')$$, '42501', null, 'only admins read SEO reports');
select throws_ok($$select * from public.seo_orphan_pages$$, '42501', null, 'the views are not readable directly');
select throws_ok($$select public.upsert_vault_secret('site_env', 'production')$$, '42501', null,
  'only the service role writes Vault secrets');

reset role;
select is(public._public_path_of('post', '{"slug": "hello"}'), '/blog/hello', 'post paths');
select is(public._public_path_of('tag', '{"slug": "ai"}'), null, 'tags have no page');

select * from finish();
rollback;
