-- pgTAP checks for 20261122100000_history_feed.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('90000000-0000-4000-8000-000000000001', 'feed-editor@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('90000000-0000-4000-8000-000000000001', 'editor');
insert into public.agent_grants (user_id, client_id, client_name, capabilities) values
  ('90000000-0000-4000-8000-000000000001', 'feed-agent', 'Claude', '{draft,publish,delete}');
insert into storage.objects (bucket_id, name) values ('media', 'feed-test/one.png');

create temp table k (name text primary key, v text) on commit drop;
grant select, insert on k to authenticated;

select ok(not has_function_privilege('authenticated', 'public._register_media_v2(text, int, int, text, int, text)', 'execute'),
  'the unwrapped register_media is not callable');
select ok(not has_function_privilege('authenticated', 'public._delete_media_v2(uuid)', 'execute'),
  'the unwrapped delete_media is not callable');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '90000000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'client_id', 'feed-agent')::text, true);

insert into k values ('cs', public.begin_changeset('Add a photo')::text);
insert into k select 'img', public.register_media('feed-test/one.png', 10, 10, 'image/png', 100, 'A photo',
  (select v::uuid from k where name = 'cs'))::text;
select is((select changeset_id::text from public.revisions where entity_type = 'media'
            and entity_key = (select v from k where name = 'img')), (select v from k where name = 'cs'),
  'an upload with a changeset belongs to it');
select lives_ok($$select public.update_media_alt((select v::uuid from k where name = 'img'), 'Better alt',
  (select v::uuid from k where name = 'cs'))$$, 'an alt change joins the same changeset');

select lives_ok($$insert into k select 'revert', public.revert_changeset((select v::uuid from k where name = 'cs'), 'publish')::text$$,
  'reverting the changeset');
reset role;
select ok((select deleted_at is not null from public.media where id = (select v::uuid from k where name = 'img')),
  'deletes the image it uploaded');
select is((select changeset_id::text from public.revisions where entity_type = 'media'
            and entity_key = (select v from k where name = 'img') and event = 'media_deleted'),
  (select v from k where name = 'revert'), 'and that delete belongs to the revert');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '90000000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'client_id', 'feed-agent')::text, true);
select is((select created_by_name from public.list_recent_versions(1)),
  'feed-editor@local.test via Claude', 'the feed names who made each version');
select ok((select bool_and(entity_type = 'media') from public.list_recent_versions(5, null, 'media')),
  'the feed can be limited to one entity type');


-- Exact paging: rows that share a timestamp are neither skipped nor repeated.
reset role;
create temp table page_rows on commit drop as
  select r.id, r.created_at from public.revisions r order by r.created_at desc, r.id desc limit 30;
grant select on page_rows to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '90000000-0000-4000-8000-000000000001',
  'role', 'authenticated', 'client_id', 'feed-agent')::text, true);
select is(
  (select array_agg(id order by created_at desc, id desc) from (
     (select f.id, f.created_at from public.list_recent_versions(10) f)
     union all
     (select f.id, f.created_at from public.list_recent_versions(20,
        (select created_at from public.list_recent_versions(10) order by created_at, id limit 1),
        null,
        (select id from public.list_recent_versions(10) order by created_at, id limit 1)) f)) both_pages),
  (select array_agg(id order by created_at desc, id desc) from page_rows),
  'two pages with the (created_at, id) cursor equal one page of 30');

select * from finish();
rollback;
