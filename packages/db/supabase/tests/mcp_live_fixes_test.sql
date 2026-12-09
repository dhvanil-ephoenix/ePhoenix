-- pgTAP checks for 20261125100000_mcp_live_fixes.sql. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select no_plan();

insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-4000-8000-000000000001', 'fix-editor@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('a0000000-0000-4000-8000-000000000001', 'editor');
insert into public.agent_grants (user_id, client_id, client_name, capabilities) values
  ('a0000000-0000-4000-8000-000000000001', 'fix-agent', 'Claude Code (website)', '{draft,publish,delete}');
insert into storage.objects (bucket_id, name) values ('media', 'fix-test/pic.png');
create temp table k (name text primary key, v text) on commit drop;
grant select, insert on k to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"fix-agent"}', true);

-- Upload an image and use it on a new page, in one changeset; then revert it live.
insert into k values ('cs', public.begin_changeset('Image on a page')::text);
insert into k select 'img', public.register_media('fix-test/pic.png', 10, 10, 'image/png', 100, 'Pic',
  (select v::uuid from k where name = 'cs'))::text;
insert into k values ('page', gen_random_uuid()::text);
select public.apply_publish(public.save_draft('page', (select v from k where name = 'page'),
  jsonb_build_object('path', '/fix-live-test', 'title', 'Fix test',
    'seo', jsonb_build_object('title', null, 'description', null, 'og_image_media_id', (select v from k where name = 'img'), 'noindex', true),
    'sections', '[]'::jsonb),
  'upsert', null, (select v::uuid from k where name = 'cs')), (select v::uuid from k where name = 'cs'));
select lives_ok($$select public.revert_changeset((select v::uuid from k where name = 'cs'), 'publish')$$,
  'a changeset that uploaded an image and used it on a page reverts live');
reset role;
select ok(not exists (select 1 from public.pages where id = (select v::uuid from k where name = 'page')), 'the page is gone');
select ok((select deleted_at is not null from public.media where id = (select v::uuid from k where name = 'img')), 'and the image is archived');

-- Labels do not nest, even when a revert is reverted (rows written by this test only).
set local role authenticated;
select public.revert_changeset((select reverted_by from public.changesets where id = (select v::uuid from k where name = 'cs')), 'publish');
reset role;
select ok(not exists (select 1 from public.revisions where created_at = now()
                        and label ~ '^(Revert to|Restore) v[0-9]+: (Revert to|Restore) v'),
  'restore and revert labels never nest');
select ok(exists (select 1 from public.pages where id = (select v::uuid from k where name = 'page')),
  'reverting the revert brings the page back');

-- rename_agent: human only.
set local role authenticated;
select throws_ok($$select public.rename_agent((select id from public.agent_grants where client_id = 'fix-agent'), 'Cursor')$$,
  '42501', null, 'an agent cannot rename itself');
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$select public.rename_agent((select id from public.agent_grants where client_id = 'fix-agent'), 'Claude Code (laptop)')$$,
  'its admin renames it');
select is((select client_name from public.agent_grants where client_id = 'fix-agent'), 'Claude Code (laptop)', 'the new name is kept');

select ok((select count(*) from public.list_deleted(null, 5, 0)) <= 5, 'list_deleted pages with a limit and an offset');

select * from finish();
rollback;
