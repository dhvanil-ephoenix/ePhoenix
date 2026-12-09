-- pgTAP checks for 20261121100000_versioning.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
--
-- Sessions are simulated with request.jwt.claims: no client_id is a human admin in the admin panel,
-- a client_id is an AI agent acting for that admin (its grant decides what it may do).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('80000000-0000-4000-8000-000000000001', 'v-owner@local.test', 'authenticated', 'authenticated'),
  ('80000000-0000-4000-8000-000000000002', 'v-editor@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values
  ('80000000-0000-4000-8000-000000000001', 'owner'),
  ('80000000-0000-4000-8000-000000000002', 'editor');
-- The editor's agents: "full" may publish and delete, "drafts" may only save drafts.
insert into public.agent_grants (user_id, client_id, client_name, capabilities) values
  ('80000000-0000-4000-8000-000000000002', 'v-full', 'Claude', '{draft,publish,delete}'),
  ('80000000-0000-4000-8000-000000000002', 'v-drafts', 'Cursor', '{draft}');

create temp table k (name text primary key, v text) on commit drop;
grant select, insert, update on k to authenticated;
grant select on k to anon;
insert into k values
  ('faq_a', '80000000-0000-4000-8000-0000000000a1'),
  ('faq_b', '80000000-0000-4000-8000-0000000000a2'),
  ('faq_c', '80000000-0000-4000-8000-0000000000a3'),
  ('faq_d', '80000000-0000-4000-8000-0000000000a4');

create function pg_temp.human(uid text default '80000000-0000-4000-8000-000000000001') returns void
language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.agent(client text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '80000000-0000-4000-8000-000000000002',
    'role', 'authenticated', 'client_id', client)::text, true);
$$;
create function pg_temp.faq(answer text) returns jsonb language sql as $$
  select jsonb_build_object('question', 'Versioning?', 'answer', answer, 'sort', 0, 'published', true);
$$;
create function pg_temp.id(name text) returns text language sql as $$ select v from k where k.name = $1 $$;
create function pg_temp.events(key text) returns text language sql as $$
  select string_agg(event, ',' order by seq) from public.revisions where entity_type = 'faq' and entity_key = key;
$$;
create function pg_temp.open_draft(key text) returns uuid language sql as $$
  select id from public.publish_queue where entity_type = 'faq' and entity_key = key and status in ('draft', 'scheduled');
$$;

-- ── Structure and privileges ────────────────────────────────────────────

select ok(not has_table_privilege('authenticated', 'public.changesets', 'insert'),
  'changesets are written only through functions');
select ok(not has_table_privilege('authenticated', 'public.revisions', 'insert'),
  'versions are written only through functions');
select ok(not has_function_privilege('authenticated', 'public._save_draft_v1(text, text, jsonb, text, text)', 'execute'),
  'the unwrapped save_draft is not callable');
select ok(not has_function_privilege('authenticated', 'public._apply_publish_admin_v1(uuid)', 'execute'),
  'the unwrapped apply_publish is not callable');
select ok(not has_function_privilege('authenticated', 'public._discard_draft_v1(uuid)', 'execute'),
  'the unwrapped discard_draft is not callable');
select ok(not has_function_privilege('authenticated', 'public._schedule_publish_v1(uuid, timestamptz)', 'execute'),
  'the unwrapped schedule_publish is not callable');
select ok(not has_function_privilege('authenticated', 'public._register_media_v1(text, int, int, text, int, text)', 'execute'),
  'the unwrapped register_media is not callable');
select ok(not has_function_privilege('authenticated', 'public._live_payload(text, text)', 'execute'),
  '_live_payload is internal');
select ok(not has_function_privilege('authenticated', 'public._use_changeset(uuid)', 'execute'),
  '_use_changeset is internal');
select ok(pg_get_triggerdef((select oid from pg_trigger where tgname = 'revisions_indexnow')) like '%''published''%',
  'IndexNow only fires for published versions');

-- ── Baseline: everything live today is version 1 or later ──────────────

select is((select count(*)::int from public.pages p
            where not exists (select 1 from public.revisions r where r.entity_type = 'page' and r.entity_key = p.id::text)),
          0, 'every live page has a version');
select is((select count(*)::int from public.media m
            where not exists (select 1 from public.revisions r where r.entity_type = 'media' and r.entity_key = m.id::text)),
          0, 'every image has a version');

-- ── Every live payload is a valid payload (deleted items can be restored) ─

do $$
declare
  r     record;
  bad   text[] := '{}';
begin
  for r in select distinct entity_type, entity_key from public.revisions where event = 'baseline' and entity_type <> 'media' loop
    begin
      perform public._validate_payload(r.entity_type, r.entity_key, 'upsert', public._live_payload(r.entity_type, r.entity_key));
    exception when others then
      bad := bad || (r.entity_type || ' ' || r.entity_key || ': ' || sqlerrm);
    end;
  end loop;
  perform set_config('test.bad_payloads', array_to_string(bad, ' | '), true);
end $$;
select is(current_setting('test.bad_payloads'), '', 'the live payload of every baseline item validates');

-- ── A human edits: every save, publish, schedule and discard is a version ─

set local role authenticated;
select pg_temp.human();

select lives_ok(format($$select public.save_draft('faq', %L, pg_temp.faq('one'))$$, pg_temp.id('faq_a')),
  'an admin saves a draft');
select lives_ok(format($$select public.apply_publish(pg_temp.open_draft(%L))$$, pg_temp.id('faq_a')),
  'and publishes it');
select lives_ok(format($$select public.save_draft('faq', %L, pg_temp.faq('two'))$$, pg_temp.id('faq_a')),
  'saves a second draft');
select lives_ok(format($$select public.schedule_publish(pg_temp.open_draft(%L), now() + interval '1 day')$$, pg_temp.id('faq_a')),
  'schedules it');
select lives_ok(format($$select public.discard_draft(pg_temp.open_draft(%L))$$, pg_temp.id('faq_a')),
  'and discards it');
select is(pg_temp.events(pg_temp.id('faq_a')), 'draft,published,draft,scheduled,discarded',
  'each step is a numbered version');
select is((select payload ->> 'answer' from public.revisions
            where entity_key = pg_temp.id('faq_a') and event = 'discarded'), 'two',
  'a discarded draft keeps its content');
select is((select created_by_name from public.list_versions('faq', pg_temp.id('faq_a')) limit 1),
  'v-owner@local.test', 'versions say who made them');

select throws_like(format($$select public.save_draft('faq', %L, pg_temp.faq('three'), 'upsert', null, null, 2)$$,
  pg_temp.id('faq_a')), '%changed since you read it (now version 5%', 'a stale expected version is refused');
select lives_ok(format($$select public.save_draft('faq', %L, pg_temp.faq('three'), 'upsert', null, null, 5)$$,
  pg_temp.id('faq_a')), 'the current expected version is accepted');

-- ── Agents and open drafts ──────────────────────────────────────────────

select pg_temp.agent('v-full');
select throws_like(format($$select public.save_draft('faq', %L, pg_temp.faq('agent'))$$, pg_temp.id('faq_a')),
  '%open draft by v-owner@local.test%', 'an agent cannot overwrite an admin''s open draft');
select throws_ok(format($$select public.apply_publish(pg_temp.open_draft(%L))$$, pg_temp.id('faq_a')),
  'P0409', null, 'nor publish it');
select throws_ok(format($$select public.discard_draft(pg_temp.open_draft(%L))$$, pg_temp.id('faq_a')),
  'P0409', null, 'nor discard it');

select lives_ok(format($$select public.save_draft('faq', %L, pg_temp.faq('agent b'))$$, pg_temp.id('faq_b')),
  'an agent saves its own draft');
select pg_temp.agent('v-drafts');
select throws_ok(format($$select public.save_draft('faq', %L, pg_temp.faq('other agent'))$$, pg_temp.id('faq_b')),
  'P0409', null, 'another agent of the same admin cannot overwrite it');
select throws_ok(format($$select public.save_draft('faq', %L, pg_temp.faq('x'))$$, pg_temp.id('faq_d')) ||
  '; select public.apply_publish(pg_temp.open_draft(' || quote_literal(pg_temp.id('faq_d')) || '))',
  '42501', null, 'a drafts-only agent cannot publish');
select throws_ok($$select public.save_draft('redirect', '/zz-v-test', '{"target_path": "/", "status": 301}')$$,
  '42501', null, 'a drafts-only agent cannot change redirects (settings)');
select pg_temp.agent('v-full');
select lives_ok(format($$select public.apply_publish(pg_temp.open_draft(%L))$$, pg_temp.id('faq_b')),
  'an agent with publish publishes its own draft');
select is((select via || ' ' || client_id from public.revisions
            where entity_key = pg_temp.id('faq_b') and event = 'published'), 'mcp v-full',
  'the version records the agent');
select is((select created_by_name from public.list_versions('faq', pg_temp.id('faq_b')) limit 1),
  'v-editor@local.test via Claude', 'and names it');

-- ── Deletes keep a copy and can be restored ─────────────────────────────

select lives_ok(format($$select public.apply_publish(public.save_draft('faq', %L, '{}', 'delete'))$$, pg_temp.id('faq_b')),
  'an agent with delete deletes an item');
select is((select payload ->> 'answer' from public.revisions
            where entity_key = pg_temp.id('faq_b') and event = 'deleted'), 'agent b',
  'the delete keeps a copy of what was deleted');
select ok(exists (select 1 from public.list_deleted('faq') where entity_key = pg_temp.id('faq_b')),
  'it is listed as recently deleted');
select is((select label from public.list_deleted('faq') where entity_key = pg_temp.id('faq_b')),
  (select label from public.revisions where entity_key = pg_temp.id('faq_b') and event = 'published' order by seq desc limit 1),
  'recently deleted names the item, not the generic delete label');
select lives_ok(format($$select public.restore_version(
    (select revision_id from public.list_deleted('faq') where entity_key = %L), 'publish')$$, pg_temp.id('faq_b')),
  'restoring the delete and publishing');
reset role;
select is((select answer from public.faqs where id = pg_temp.id('faq_b')::uuid), 'agent b',
  'brings the item back as it was');
set local role authenticated;
select pg_temp.agent('v-full');
select ok(not exists (select 1 from public.list_deleted('faq') where entity_key = pg_temp.id('faq_b')),
  'and it is no longer listed as deleted');
select ok(exists (select 1 from public.revisions where entity_key = pg_temp.id('faq_b') and event = 'restored'
                    and restored_from is not null), 'the restore points at the version it came from');

-- ── Changesets: revert a batch, and revert the revert ───────────────────

-- faq_c exists before the changeset; faq_d is created in it; faq_b is deleted in it.
select lives_ok(format($$select public.apply_publish(public.save_draft('faq', %L, pg_temp.faq('c before')))$$,
  pg_temp.id('faq_c')), 'faq_c is live before the task');
select lives_ok($$insert into k values ('cs', public.begin_changeset('Rewrite the FAQs')::text)$$,
  'an agent opens a changeset');
select lives_ok(format($$select public.apply_publish(public.save_draft('faq', %L, pg_temp.faq('c after'), 'upsert', null, %L), %L)$$,
  pg_temp.id('faq_c'), pg_temp.id('cs'), pg_temp.id('cs')), 'changes an item in it');
select lives_ok(format($$select public.apply_publish(public.save_draft('faq', %L, pg_temp.faq('d new'), 'upsert', null, %L), %L)$$,
  pg_temp.id('faq_d'), pg_temp.id('cs'), pg_temp.id('cs')), 'creates an item in it');
select lives_ok(format($$select public.apply_publish(public.save_draft('faq', %L, '{}', 'delete', null, %L), %L)$$,
  pg_temp.id('faq_b'), pg_temp.id('cs'), pg_temp.id('cs')), 'deletes an item in it');
select is((select items from public.list_changesets() where id = pg_temp.id('cs')::uuid), 3,
  'the changeset lists the three items');
select is(jsonb_array_length(public.get_changeset(pg_temp.id('cs')::uuid) -> 'items'), 3,
  'get_changeset returns each item with its versions');

select pg_temp.agent('v-drafts');
select throws_ok(format($$select public.save_draft('faq', %L, pg_temp.faq('x'), 'upsert', null, %L)$$,
  pg_temp.id('faq_c'), pg_temp.id('cs')), '42501', null, 'another agent cannot add to the changeset');
select throws_ok(format($$select public.revert_changeset(%L, 'publish')$$, pg_temp.id('cs')),
  '42501', null, 'a drafts-only agent cannot revert and publish');

select pg_temp.agent('v-full');
select lives_ok(format($$insert into k values ('revert', public.revert_changeset(%L, 'publish')::text)$$, pg_temp.id('cs')),
  'the agent reverts the changeset and publishes');
reset role;
select is((select answer from public.faqs where id = pg_temp.id('faq_c')::uuid), 'c before',
  'a changed item is back to how it was');
select ok(not exists (select 1 from public.faqs where id = pg_temp.id('faq_d')::uuid),
  'an item it created is gone');
select is((select answer from public.faqs where id = pg_temp.id('faq_b')::uuid), 'agent b',
  'an item it deleted is back');
select is((select status from public.changesets where id = pg_temp.id('cs')::uuid), 'reverted',
  'the changeset is marked reverted');
select is((select reverts::text from public.changesets where id = pg_temp.id('revert')::uuid), pg_temp.id('cs'),
  'the revert is its own changeset');

set local role authenticated;
select pg_temp.agent('v-full');
select lives_ok(format($$select public.revert_changeset(%L, 'publish')$$, pg_temp.id('revert')),
  'reverting the revert');
reset role;
select is((select answer from public.faqs where id = pg_temp.id('faq_c')::uuid), 'c after',
  'puts the change back');
select ok(exists (select 1 from public.faqs where id = pg_temp.id('faq_d')::uuid), 'and the created item');
select ok(not exists (select 1 from public.faqs where id = pg_temp.id('faq_b')::uuid), 'and the delete');

-- A revert is refused when someone changed an item afterwards.
set local role authenticated;
select pg_temp.agent('v-full');
insert into k values ('cs2', public.begin_changeset('Second task')::text);
select public.apply_publish(public.save_draft('faq', pg_temp.id('faq_c'), pg_temp.faq('c agent'), 'upsert', null,
  pg_temp.id('cs2')::uuid), pg_temp.id('cs2')::uuid);
select pg_temp.human();
select public.apply_publish(public.save_draft('faq', pg_temp.id('faq_c'), pg_temp.faq('c human')));
select pg_temp.agent('v-full');
select throws_like(format($$select public.revert_changeset(%L)$$, pg_temp.id('cs2')),
  '%changed after the changeset%', 'a revert over someone else''s later change is refused');

-- Revert as drafts: nothing goes live until someone publishes.
insert into k values ('cs3', public.begin_changeset('Third task')::text);
select pg_temp.human();
select pg_temp.agent('v-full');
select public.apply_publish(public.save_draft('faq', pg_temp.id('faq_d'), pg_temp.faq('d agent'), 'upsert', null,
  pg_temp.id('cs3')::uuid), pg_temp.id('cs3')::uuid);
select lives_ok(format($$select public.revert_changeset(%L)$$, pg_temp.id('cs3')), 'reverting as drafts');
reset role;
select is((select answer from public.faqs where id = pg_temp.id('faq_d')::uuid), 'd agent',
  'leaves the live content alone');
select is((select payload ->> 'answer' from public.publish_queue
            where entity_key = pg_temp.id('faq_d') and status = 'draft'), 'd new',
  'and opens a draft with the content from before');

-- ── Media: versioned, soft-deleted and restorable ───────────────────────

insert into storage.objects (bucket_id, name) values ('media', 'v-test/photo.png');
set local role authenticated;
select pg_temp.human();
insert into k values ('img', public.register_media('v-test/photo.png', 10, 10, 'image/png', 100, 'First alt')::text);
select public.update_media_alt(pg_temp.id('img')::uuid, 'Second alt');
select is((select string_agg(event, ',' order by seq) from public.revisions where entity_type = 'media'
            and entity_key = pg_temp.id('img')), 'media_created,media_updated', 'image changes are versions');
select is(public.delete_media(pg_temp.id('img')::uuid), 'v-test/photo.png', 'deleting returns the path to archive');
reset role;
select ok((select deleted_at is not null from public.media where id = pg_temp.id('img')::uuid),
  'the row is kept, marked deleted');
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select is((select count(*)::int from public.media where id = pg_temp.id('img')::uuid), 0,
  'the website no longer sees it');
set local role authenticated;
select pg_temp.human();
select ok(exists (select 1 from public.list_deleted('media') where entity_key = pg_temp.id('img')),
  'it is listed as recently deleted');
select is(public.restore_media(pg_temp.id('img')::uuid), 'v-test/photo.png', 'restoring it');
select lives_ok(format($$select public.restore_version(
    (select id from public.revisions where entity_type = 'media' and entity_key = %L and event = 'media_created'))$$,
  pg_temp.id('img')), 'restoring an older image version');
select is((select alt from public.media where id = pg_temp.id('img')::uuid), 'First alt', 'puts its alt text back');

select pg_temp.agent('v-drafts');
select throws_ok(format($$select public.delete_media(%L)$$, pg_temp.id('img')), '42501', null,
  'a drafts-only agent cannot delete images');

select * from finish();
rollback;
