-- pgTAP checks for 20261120100000_agents.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
--
-- Sessions are simulated with request.jwt.claims: no client_id is a human admin session, a
-- client_id is an AI agent. Internal helpers (not executable by authenticated) are checked as the
-- migration owner with the same claims; everything public is checked as authenticated.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into auth.users (id, email, aud, role) values
  ('70000000-0000-4000-8000-000000000001', 'agent-owner@local.test', 'authenticated', 'authenticated'),
  ('70000000-0000-4000-8000-000000000002', 'agent-editor@local.test', 'authenticated', 'authenticated'),
  ('70000000-0000-4000-8000-000000000003', 'agent-user@local.test', 'authenticated', 'authenticated');
insert into public.admins (user_id, role) values
  ('70000000-0000-4000-8000-000000000001', 'owner'),
  ('70000000-0000-4000-8000-000000000002', 'editor');
insert into public.leads (id, full_name, email, details, ip_hash) values
  ('70000000-0000-4000-8000-0000000000b1', 'Agent Lead', 'lead@local.test', 'Hello', repeat('a', 64));
insert into public.publish_queue (id, entity_type, entity_key, action, status) values
  ('70000000-0000-4000-8000-0000000000c1', 'redirect', '/zz-agent-test', 'delete', 'discarded');
insert into public.revisions (id, entity_type, entity_key, action, payload, via) values
  ('70000000-0000-4000-8000-0000000000d1', 'redirect', '/zz-agent-test', 'delete', '{}', 'admin');

-- Grant ids by client id, readable from every session.
create temp table g (k text primary key, id uuid) on commit drop;
grant select on g to authenticated;

-- ── Tables and privileges ───────────────────────────────────────────────
select throws_ok(
  $$insert into public.agent_grants (user_id, client_id, client_name, capabilities)
    values ('70000000-0000-4000-8000-000000000002', 'x', 'X', '{publish}')$$,
  '23514', null, 'a grant always includes draft');
select throws_ok(
  $$insert into public.agent_grants (user_id, client_id, client_name, capabilities)
    values ('70000000-0000-4000-8000-000000000002', 'x', 'X', '{draft,users}')$$,
  '23514', null, 'a grant holds known permissions only');

select ok(not has_table_privilege('authenticated', 'public.agent_grants', 'insert'), 'grants are written only through functions');
select ok(not has_table_privilege('authenticated', 'public.agent_calls', 'insert'), 'calls are written only through log_agent_call');
select ok(not has_table_privilege('authenticated', 'public.agent_rate', 'select'), 'rate counters are internal');
select ok(not has_table_privilege('anon', 'public.agent_grants', 'select'), 'visitors cannot read grants');
select ok(not has_function_privilege('authenticated', 'public._require_capability(text)', 'execute'), '_require_capability is internal');
select ok(not has_function_privilege('authenticated', 'public._require_human_admin()', 'execute'), '_require_human_admin is internal');
select ok(not has_function_privilege('authenticated', 'public._actor()', 'execute'), '_actor is internal');
select ok(has_function_privilege('authenticated', 'public._agent_has(text)', 'execute'), 'policies can use _agent_has');
select ok(not has_function_privilege('authenticated', 'public.list_admins_v2()', 'execute'),
  'the unwrapped list_admins is not callable');
select ok(not has_function_privilege('authenticated', 'public.set_admin_role_v2(uuid, text)', 'execute'),
  'the unwrapped set_admin_role is not callable');
select ok(not has_function_privilege('authenticated', 'public.set_admin_role_by_email_v2(text, text)', 'execute'),
  'the unwrapped set_admin_role_by_email is not callable');
select ok(not has_function_privilege('authenticated', 'public.remove_admin_v2(uuid)', 'execute'),
  'the unwrapped remove_admin is not callable');
select ok(not has_function_privilege('authenticated', 'public.update_lead_v2(uuid, text, text)', 'execute'),
  'the unwrapped update_lead is not callable');
select ok(not has_function_privilege('anon', 'public.grant_agent(text, text, text[])', 'execute'), 'visitors cannot grant agents');

-- ── A human session: unchanged ──────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "70000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);

select ok(public.grant_agent(' c-draft ', ' Claude ', '{}') is not null, 'an admin approves an agent');
select lives_ok($$select public.grant_agent('c-full', 'Cursor', '{settings,publish,leads,delete}')$$,
  'an admin approves an agent with every permission');
select lives_ok($$select public.grant_agent('c-revoked', 'Old agent', '{publish}')$$, 'a third agent');
select throws_ok($$select public.grant_agent('c-x', 'X', '{draft,users}')$$, 'P0422', 'Unknown permission "users".',
  'unknown permissions are refused');
select throws_ok($$select public.grant_agent('', 'X', '{}')$$, 'P0422', null, 'a client id is required');
select throws_ok($$select public.grant_agent('c-x', '  ', '{}')$$, 'P0422', null, 'a name is required');

select is((select capabilities from public.agent_grants where client_id = 'c-draft'), array['draft'],
  'a new agent starts at drafts only, client id and name trimmed');
select is((select client_name from public.agent_grants where client_id = 'c-draft'), 'Claude', 'the name is trimmed');
select is((select capabilities from public.agent_grants where client_id = 'c-full'),
  array['draft', 'publish', 'delete', 'leads', 'settings'], 'draft is added and the order is fixed');

select lives_ok($$select public.revoke_agent((select id from public.agent_grants where client_id = 'c-revoked'))$$,
  'an admin revokes their own agent');
select ok((select revoked_at is not null from public.agent_grants where client_id = 'c-revoked'), 'the grant is revoked');

select is(public.agent_context() ->> 'is_admin', 'true', 'agent_context: a human admin');
select is(public.agent_context() ->> 'revoked', 'false', 'agent_context: a human session is never revoked');
select ok(public.agent_context() -> 'client_id' = 'null'::jsonb, 'agent_context: no client id for a human');
select is((select count(*)::int from public.agent_grants), 3, 'an admin reads their own grants');
select is((select count(*)::int from public.list_agents()), 3, 'list_agents lists their own agents');
select is((select count(*)::int from public.leads where id = '70000000-0000-4000-8000-0000000000b1'), 1,
  'a human admin still reads leads');
select is((select count(*)::int from public.publish_queue where id = '70000000-0000-4000-8000-0000000000c1'), 1,
  'a human admin still reads the queue');
select lives_ok($$select public.update_lead('70000000-0000-4000-8000-0000000000b1', 'contacted', null)$$,
  'a human admin still updates leads');
select throws_ok($$select public.log_agent_call('x', true, null, 1)$$, '42501', null, 'a human session logs no agent calls');

reset role;
insert into g select client_id, id from public.agent_grants
 where user_id = '70000000-0000-4000-8000-000000000002';
select is((select via from public._actor()), 'admin', '_actor: a human session is via admin');
select ok((select client_id is null from public._actor()), '_actor: no client id');
select lives_ok($$select public._require_capability('publish')$$, 'a human admin has every permission');
select lives_ok($$select public._require_capability('settings')$$, 'including settings');
select throws_ok($$select public._require_capability('users')$$, 'P0422', null, 'an unknown permission is an error');
select lives_ok($$select public._require_human_admin()$$, 'a human admin passes _require_human_admin');
select is((select count(*)::int from public.agent_rate where grant_id in (select id from g)), 0, 'human writes are not rate counted');

-- A signed-in non-admin can't approve agents.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "70000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select throws_ok($$select public.grant_agent('c-y', 'Y', '{}')$$, '42501', null, 'a non-admin cannot approve agents');
select is((select count(*)::int from public.agent_grants), 0, 'a non-admin reads no grants');

-- ── An agent with no grant ──────────────────────────────────────────────
select set_config('request.jwt.claims',
  '{"sub": "70000000-0000-4000-8000-000000000002", "role": "authenticated", "client_id": "c-unknown"}', true);
select is(public.agent_context() ->> 'revoked', 'true', 'agent_context: an unknown agent counts as revoked');
select is(public.agent_context() -> 'capabilities', '[]'::jsonb, 'agent_context: and has no permissions');
select is((select count(*)::int from public.leads where id = '70000000-0000-4000-8000-0000000000b1'), 0,
  'an unknown agent sees no leads');
select is((select count(*)::int from public.publish_queue where id = '70000000-0000-4000-8000-0000000000c1'), 0,
  'an unknown agent sees no queue');
select is((select count(*)::int from public.revisions where id = '70000000-0000-4000-8000-0000000000d1'), 0,
  'an unknown agent sees no revisions');
select is((select count(*)::int from public.admins), 0, 'an unknown agent sees no admins row');
select throws_ok($$select public.update_lead('70000000-0000-4000-8000-0000000000b1', 'qualified', null)$$,
  '42501', 'This agent has no access. Approve it again from the admin.', 'an unknown agent cannot update leads');
select throws_ok($$select public.log_agent_call('save_draft', true, null, 5)$$, '42501', null,
  'an unknown agent cannot log calls');

reset role;
select throws_ok($$select public._require_capability('draft')$$, '42501',
  'This agent has no access. Approve it again from the admin.', 'an unknown agent cannot write');

-- ── A drafts-only agent ─────────────────────────────────────────────────
select set_config('request.jwt.claims',
  '{"sub": "70000000-0000-4000-8000-000000000002", "role": "authenticated", "client_id": "c-draft"}', true);
select is((select via from public._actor()), 'mcp', '_actor: an agent is via mcp');
select is((select client_id from public._actor()), 'c-draft', '_actor: with its client id');
select is((select user_id from public._actor()), '70000000-0000-4000-8000-000000000002'::uuid, '_actor: acting as its user');
select lives_ok($$select public._require_capability('draft')$$, 'a drafts-only agent saves drafts');
select ok((select last_used_at is not null from public.agent_grants where client_id = 'c-draft'), 'last_used_at is set');
select throws_ok($$select public._require_capability('publish')$$, '42501',
  'This agent may not publish. An admin can allow it under AI agents.', 'a drafts-only agent cannot publish');
select throws_ok($$select public._require_capability('delete')$$, '42501',
  'This agent may not delete. An admin can allow it under AI agents.', 'a drafts-only agent cannot delete');
select throws_ok($$select public._require_capability('leads')$$, '42501',
  'This agent may not work with leads. An admin can allow it under AI agents.', 'a drafts-only agent cannot use leads');
select throws_ok($$select public._require_capability('settings')$$, '42501',
  'This agent may not change settings. An admin can allow it under AI agents.', 'a drafts-only agent cannot change settings');
select throws_ok($$select public._require_human_admin()$$, '42501', 'AI agents cannot do this.',
  'an agent fails _require_human_admin');
select is(public._agent_has('draft'), true, '_agent_has: draft');
select is(public._agent_has('publish'), false, '_agent_has: not publish');

set local role authenticated;
select is(public.agent_context() -> 'capabilities', '["draft"]'::jsonb, 'agent_context: its permissions');
select is(public.agent_context() ->> 'client_name', 'Claude', 'agent_context: its name');
select is(public.agent_context() ->> 'revoked', 'false', 'agent_context: active');
select is(public.agent_context() ->> 'role', 'editor', 'agent_context: its user''s role');
select is((select count(*)::int from public.leads where id = '70000000-0000-4000-8000-0000000000b1'), 0,
  'leads are hidden from an agent without leads');
select is((select count(*)::int from public.publish_queue where id = '70000000-0000-4000-8000-0000000000c1'), 1,
  'a drafts-only agent reads the queue');
select is((select count(*)::int from public.revisions where id = '70000000-0000-4000-8000-0000000000d1'), 1,
  'a drafts-only agent reads revisions');
select is((select count(*)::int from public.admins), 1, 'a drafts-only agent reads its user''s admins row');
select is((select count(*)::int from public.agent_grants), 0, 'an agent reads no grants');
select throws_ok($$select public.update_lead('70000000-0000-4000-8000-0000000000b1', 'qualified', null)$$,
  '42501', null, 'a drafts-only agent cannot update leads');

select lives_ok($$select public.log_agent_call('  save_draft  ', true, '  ', -3)$$, 'an agent logs a call');
select is((select count(*)::int from public.agent_calls), 0, 'an agent cannot read the call log');

-- Grant management is refused for agent sessions.
select throws_ok($$select public.grant_agent('c-new', 'New', '{publish}')$$, '42501', 'AI agents cannot do this.',
  'an agent cannot approve agents');
select throws_ok($$select public.update_agent_capabilities((select id from g where k = 'c-draft'), '{publish}')$$,
  '42501', 'AI agents cannot do this.', 'an agent cannot raise its own permissions');
select throws_ok($$select public.revoke_agent((select id from g where k = 'c-full'))$$,
  '42501', 'AI agents cannot do this.', 'an agent cannot revoke agents');
select throws_ok($$select * from public.list_agents()$$, '42501', 'AI agents cannot do this.', 'an agent cannot list agents');

reset role;
select is((select tool || '|' || ok::text || '|' || coalesce(error, '-') || '|' || ms::text from public.agent_calls where grant_id in (select id from g)),
  'save_draft|true|-|0', 'the call is logged, trimmed');
select is((select count(*)::int from public.agent_rate where grant_id in (select id from g)), 1, 'agent writes are rate counted');

-- ── An owner's agent never manages admins ───────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "70000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok($$select public.grant_agent('c-owner', 'Owner agent', '{publish,delete,leads,settings}')$$,
  'an owner approves an agent with every permission');
select set_config('request.jwt.claims',
  '{"sub": "70000000-0000-4000-8000-000000000001", "role": "authenticated", "client_id": "c-owner"}', true);
select throws_ok($$select public.set_admin_role('70000000-0000-4000-8000-000000000003', 'editor')$$,
  '42501', 'AI agents cannot do this.', 'an agent cannot grant roles');
select throws_ok($$select public.set_admin_role_by_email('agent-user@local.test', 'owner')$$,
  '42501', 'AI agents cannot do this.', 'an agent cannot grant roles by email');
select throws_ok($$select public.remove_admin('70000000-0000-4000-8000-000000000002')$$,
  '42501', 'AI agents cannot do this.', 'an agent cannot remove admins');
select throws_ok($$select * from public.list_admins()$$, '42501', 'AI agents cannot do this.',
  'an agent cannot list admins');
select is((select role from public.admins where user_id = '70000000-0000-4000-8000-000000000001'), 'owner',
  'the owner''s own row is still readable to its agent');

-- ── A full agent ────────────────────────────────────────────────────────
select set_config('request.jwt.claims',
  '{"sub": "70000000-0000-4000-8000-000000000002", "role": "authenticated", "client_id": "c-full"}', true);
select is((select count(*)::int from public.leads where id = '70000000-0000-4000-8000-0000000000b1'), 1,
  'an agent with leads reads leads');
select lives_ok($$select public.update_lead('70000000-0000-4000-8000-0000000000b1', 'qualified', 'Via agent')$$,
  'an agent with leads updates leads');
reset role;
select lives_ok($$select public._require_capability('publish')$$, 'an agent with publish publishes');
select lives_ok($$select public._require_capability('settings')$$, 'an agent with settings changes settings');

-- ── The rate limit ──────────────────────────────────────────────────────
delete from public.agent_rate where grant_id = (select id from g where k = 'c-full');
select lives_ok($q$do $d$ begin for i in 1..120 loop perform public._require_capability('draft'); end loop; end $d$$q$,
  '120 writes in a minute are allowed');
select throws_ok($$select public._require_capability('draft')$$, 'P0429', 'Too many changes; at most 120 a minute.',
  'the 121st write in a minute is refused');
select is((select count from public.agent_rate where grant_id = (select id from g where k = 'c-full')), 120,
  'a refused write is not counted');
update public.agent_rate set window_start = now() - interval '61 seconds'
 where grant_id = (select id from g where k = 'c-full');
select lives_ok($$select public._require_capability('draft')$$, 'the next minute starts a new window');
select is((select count from public.agent_rate where grant_id = (select id from g where k = 'c-full')), 1,
  'the new window counts from one');

-- ── A revoked agent ─────────────────────────────────────────────────────
select set_config('request.jwt.claims',
  '{"sub": "70000000-0000-4000-8000-000000000002", "role": "authenticated", "client_id": "c-revoked"}', true);
select throws_ok($$select public._require_capability('draft')$$, '42501',
  'This agent has no access. Approve it again from the admin.', 'a revoked agent cannot write');
set local role authenticated;
select is(public.agent_context() ->> 'revoked', 'true', 'agent_context: revoked');
select is(public.agent_context() ->> 'client_name', 'Old agent', 'agent_context: still names the agent');
select is((select count(*)::int from public.publish_queue where id = '70000000-0000-4000-8000-0000000000c1'), 0,
  'a revoked agent sees no queue');
select throws_ok($$select public.log_agent_call('save_draft', false, 'denied', 1)$$, '42501', null,
  'a revoked agent cannot log calls');

-- Re-approving restores it.
select set_config('request.jwt.claims', '{"sub": "70000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is(public.grant_agent('c-revoked', 'Old agent', '{}'), (select id from g where k = 'c-revoked'),
  're-approving keeps the same grant');
select ok((select revoked_at is null from public.agent_grants where client_id = 'c-revoked'), 'and clears revoked_at');
select is((select capabilities from public.agent_grants where client_id = 'c-revoked'), array['draft'],
  'with the permissions chosen again');

-- ── Who can change whose grant ──────────────────────────────────────────
select throws_ok($$select public.revoke_agent('70000000-0000-4000-8000-0000000000ff')$$,
  'P0404', 'That agent does not exist.', 'an unknown grant');
select is((select count(*)::int from public.agent_calls), 1, 'an admin reads their agents'' calls');
select is((select calls_24h from public.list_agents() where client_id = 'c-draft'), 1, 'list_agents counts calls');

reset role;
insert into g select client_id, id from public.agent_grants where client_id = 'c-owner';
set local role authenticated;
select throws_ok($$select public.update_agent_capabilities((select id from g where k = 'c-owner'), '{publish}')$$,
  '42501', null, 'an editor cannot change the owner''s agent');
select throws_ok($$select public.revoke_agent((select id from g where k = 'c-owner'))$$,
  '42501', null, 'an editor cannot revoke the owner''s agent');

-- An owner sees and manages every grant.
select set_config('request.jwt.claims', '{"sub": "70000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is((select count(*)::int from public.list_agents() where id in (select id from g)), 4, 'an owner lists every agent');
select ok((select count(*) from public.list_admins() where email like 'agent-%@local.test') = 2,
  'a human owner still lists admins');
select is((select user_email from public.list_agents() where client_id = 'c-full'), 'agent-editor@local.test',
  'list_agents names each agent''s user');
select is((select count(*)::int from public.agent_grants where id in (select id from g)), 4, 'an owner reads every grant');
select is((select count(*)::int from public.agent_calls where grant_id in (select id from g)), 1, 'an owner reads every call');
select lives_ok($$select public.update_agent_capabilities((select id from g where k = 'c-full'), '{}')$$,
  'an owner changes an editor''s agent');
select is((select capabilities from public.agent_grants where client_id = 'c-full'), array['draft'],
  'down to drafts only');
select lives_ok($$select public.revoke_agent((select id from g where k = 'c-full'))$$, 'an owner revokes an editor''s agent');

reset role;
select set_config('request.jwt.claims',
  '{"sub": "70000000-0000-4000-8000-000000000002", "role": "authenticated", "client_id": "c-full"}', true);
select throws_ok($$select public._require_capability('draft')$$, '42501',
  'This agent has no access. Approve it again from the admin.', 'a revoked agent is blocked on its next call');

select * from finish();
rollback;
