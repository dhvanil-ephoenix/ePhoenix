-- pgTAP checks for 20261127100000_revert_restored_media.sql. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select no_plan();

insert into auth.users (id, email, aud, role) values
  ('b0000000-0000-4000-8000-000000000001', 'rr-editor@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values ('b0000000-0000-4000-8000-000000000001', 'editor');
insert into public.agent_grants (user_id, client_id, client_name, capabilities) values
  ('b0000000-0000-4000-8000-000000000001', 'rr-agent', 'RR', '{draft,publish,delete}');
insert into storage.objects (bucket_id, name) values ('media', 'rr-test/pic.png');
create temp table k (name text primary key, v text) on commit drop;
grant select, insert on k to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated","client_id":"rr-agent"}', true);
insert into k values ('cs', public.begin_changeset('Upload')::text);
insert into k select 'img', public.register_media('rr-test/pic.png', 10, 10, 'image/png', 100, 'Pic',
  (select v::uuid from k where name = 'cs'))::text;
-- Revert the upload (image deleted), then revert that revert (image restored), then revert again.
insert into k select 'r1', public.revert_changeset((select v::uuid from k where name = 'cs'), 'publish')::text;
insert into k select 'r2', public.revert_changeset((select v::uuid from k where name = 'r1'), 'publish')::text;
select ok((select deleted_at is null from public.media where id = (select v::uuid from k where name = 'img')),
  'reverting the revert restores the image');
select lives_ok($$select public.revert_changeset((select v::uuid from k where name = 'r2'), 'publish')$$,
  'reverting the restore');
select ok((select deleted_at is not null from public.media where id = (select v::uuid from k where name = 'img')),
  'deletes the image again');

select * from finish();
rollback;
