-- AI agents: per-agent permissions for the MCP server at /api/mcp.
--
-- An agent logs in with Supabase OAuth 2.1 and acts as the user who approved it. Its access token
-- is a normal user token plus a client_id claim, so it could call PostgREST directly: the database
-- is the real enforcement.
--
--   * A session with no client_id claim is a human admin session; nothing changes for it.
--   * A session with one is an agent. It needs an active agent_grants row for (user, client), and
--     every write checks the permission it needs with _require_capability(): draft (always),
--     publish, delete, leads or settings. Writes are limited to 120 a minute per grant.
--   * Revoking a grant blocks the agent on its next call, not when its token expires.
--   * Agents can never manage admin users or agent grants.
--
-- Chain links extended here: list_admins, set_admin_role, set_admin_role_by_email, remove_admin and
-- update_lead (each renamed to _v2 and wrapped, as in the earlier migrations).

-- ── Tables ──────────────────────────────────────────────────────────────

create table public.agent_grants (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  client_id     text not null check (char_length(client_id) between 1 and 200),
  client_name   text not null check (char_length(client_name) between 1 and 200),
  capabilities  text[] not null default '{draft}'
                  check (capabilities <@ array['draft', 'publish', 'delete', 'leads', 'settings']
                         and 'draft' = any (capabilities)),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  unique (user_id, client_id)
);

comment on table public.agent_grants is
  'AI agents (OAuth clients) a user has approved, with what each may do. Written only through grant_agent() and friends.';

-- Only real changes move updated_at; last_used_at is bumped on every agent write.
create trigger agent_grants_touch
  before update of client_name, capabilities, revoked_at on public.agent_grants
  for each row execute function public.touch_updated_at();

create table public.agent_calls (
  id          bigint generated always as identity primary key,
  grant_id    uuid not null references public.agent_grants (id) on delete cascade,
  tool        text not null check (char_length(tool) between 1 and 100),
  ok          boolean not null,
  error       text check (char_length(error) <= 500),
  ms          int check (ms >= 0),
  created_at  timestamptz not null default now()
);

comment on table public.agent_calls is 'One row per MCP tool call. Written only through log_agent_call().';

create index agent_calls_grant_idx on public.agent_calls (grant_id, created_at desc);

create table public.agent_rate (
  grant_id      uuid primary key references public.agent_grants (id) on delete cascade,
  window_start  timestamptz not null,
  count         int not null
);

comment on table public.agent_rate is 'Write counters per grant for a fixed one-minute window. Internal.';

alter table public.agent_grants enable row level security;
alter table public.agent_calls enable row level security;
alter table public.agent_rate enable row level security;

revoke all on public.agent_grants, public.agent_calls, public.agent_rate from anon;
revoke insert, update, delete, truncate on public.agent_grants, public.agent_calls from authenticated;
revoke all on public.agent_rate from authenticated;
grant select on public.agent_grants, public.agent_calls to authenticated;

-- A human admin session reads its own grants; an owner reads everyone's. Agents read none.
create policy "admins read their agents" on public.agent_grants
  for select to authenticated
  using (
    (select auth.jwt() ->> 'client_id') is null
    and (
      (user_id = (select auth.uid()) and (select public.is_admin()))
      or (select public.is_owner())
    )
  );

-- The calls of the grants the session can see (the subquery is filtered by the policy above).
create policy "admins read their agents' calls" on public.agent_calls
  for select to authenticated
  using (
    (select auth.jwt() ->> 'client_id') is null
    and exists (select 1 from public.agent_grants g where g.id = grant_id)
  );

-- agent_rate: no policies and no grants; only the functions below touch it.

-- ── Who is calling ──────────────────────────────────────────────────────

/** The caller: user id, OAuth client id (null for a human session), and 'mcp' or 'admin'. */
create or replace function public._actor()
returns table (user_id uuid, client_id text, via text)
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid(), c, case when c is null then 'admin' else 'mcp' end
    from (select nullif(auth.jwt() ->> 'client_id', '') as c) s;
$$;

/** Canonical permission list: always draft, known names only, in a fixed order. P0422 otherwise. */
create or replace function public._agent_caps(p_caps text[])
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  known constant text[] := array['draft', 'publish', 'delete', 'leads', 'settings'];
  bad text;
begin
  select c into bad from unnest(coalesce(p_caps, '{}')) c where c is null or not c = any (known) limit 1;
  if found then
    raise exception 'Unknown permission "%".', coalesce(bad, 'null') using errcode = 'P0422';
  end if;
  return array(
    select k from unnest(known) with ordinality as t(k, n)
     where k = 'draft' or k = any (p_caps)
     order by n
  );
end;
$$;

/** True for a human session; for an agent, true when its active grant includes p_cap. */
create or replace function public._agent_has(p_cap text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when nullif(auth.jwt() ->> 'client_id', '') is null then true
    else exists (
      select 1 from public.agent_grants g
       where g.user_id = auth.uid()
         and g.client_id = nullif(auth.jwt() ->> 'client_id', '')
         and g.revoked_at is null
         and (p_cap = 'draft' or p_cap = any (g.capabilities))
    )
  end;
$$;

/** Admins only, and never an agent. */
create or replace function public._require_human_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_admin();
  if nullif(auth.jwt() ->> 'client_id', '') is not null then
    raise exception 'AI agents cannot do this.' using errcode = '42501';
  end if;
end;
$$;

/**
 * The check every write runs: an admin, and for an agent an active grant with p_cap, within
 * 120 writes a minute. Bumps the grant's last_used_at.
 */
create or replace function public._require_capability(p_cap text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  client  text := nullif(auth.jwt() ->> 'client_id', '');
  g       public.agent_grants;
  n       int;
begin
  if p_cap is null or p_cap not in ('draft', 'publish', 'delete', 'leads', 'settings') then
    raise exception 'Unknown permission "%".', coalesce(p_cap, 'null') using errcode = 'P0422';
  end if;
  perform public._require_admin();
  if client is null then
    return;
  end if;

  select * into g from public.agent_grants
   where user_id = auth.uid() and client_id = client and revoked_at is null;
  if not found then
    raise exception 'This agent has no access. Approve it again from the admin.' using errcode = '42501';
  end if;
  if p_cap <> 'draft' and not p_cap = any (g.capabilities) then
    raise exception 'This agent may not %. An admin can allow it under AI agents.',
      case p_cap
        when 'publish' then 'publish'
        when 'delete' then 'delete'
        when 'leads' then 'work with leads'
        when 'settings' then 'change settings'
      end
      using errcode = '42501';
  end if;

  insert into public.agent_rate as r (grant_id, window_start, count)
  values (g.id, now(), 1)
  on conflict (grant_id) do update
    set window_start = case when now() - r.window_start >= interval '1 minute' then now() else r.window_start end,
        count = case when now() - r.window_start >= interval '1 minute' then 1 else r.count + 1 end
  returning r.count into n;
  if n > 120 then
    raise exception 'Too many changes; at most 120 a minute.' using errcode = 'P0429';
  end if;

  update public.agent_grants set last_used_at = now() where id = g.id;
end;
$$;

/**
 * What the MCP needs on every request. For an agent, revoked is true when its grant is missing or
 * revoked, and capabilities is then empty. A human admin has every permission.
 */
create or replace function public.agent_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  client  text := nullif(auth.jwt() ->> 'client_id', '');
  r       text;
  g       public.agent_grants;
begin
  select a.role into r from public.admins a where a.user_id = auth.uid();
  if client is null then
    return jsonb_build_object(
      'is_admin', r is not null, 'role', r, 'client_id', null, 'client_name', null,
      'capabilities', case when r is not null
                        then to_jsonb(array['draft', 'publish', 'delete', 'leads', 'settings'])
                        else '[]'::jsonb end,
      'revoked', false);
  end if;
  select * into g from public.agent_grants where user_id = auth.uid() and client_id = client;
  return jsonb_build_object(
    'is_admin', r is not null, 'role', r, 'client_id', client, 'client_name', g.client_name,
    'capabilities', case when g.id is not null and g.revoked_at is null
                      then to_jsonb(g.capabilities) else '[]'::jsonb end,
    'revoked', g.id is null or g.revoked_at is not null);
end;
$$;

-- ── Managing grants (human admin sessions only) ─────────────────────────

/** Approves an agent for the signed-in user (the OAuth consent page). Re-approving restores it. */
create or replace function public.grant_agent(p_client_id text, p_client_name text, p_capabilities text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caps  text[];
  gid   uuid;
begin
  perform public._require_human_admin();
  if char_length(coalesce(btrim(p_client_id), '')) not between 1 and 200 then
    raise exception 'The agent needs a client id of 1 to 200 characters.' using errcode = 'P0422';
  end if;
  if char_length(coalesce(btrim(p_client_name), '')) not between 1 and 200 then
    raise exception 'The agent needs a name of 1 to 200 characters.' using errcode = 'P0422';
  end if;
  caps := public._agent_caps(p_capabilities);
  insert into public.agent_grants (user_id, client_id, client_name, capabilities)
  values (auth.uid(), btrim(p_client_id), btrim(p_client_name), caps)
  on conflict (user_id, client_id) do update
    set client_name = excluded.client_name, capabilities = excluded.capabilities, revoked_at = null
  returning id into gid;
  return gid;
end;
$$;

/** The grant, when the caller may change it: its own user, or an owner. */
create or replace function public._agent_grant_for_change(p_grant_id uuid)
returns public.agent_grants
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.agent_grants;
begin
  perform public._require_human_admin();
  select * into g from public.agent_grants where id = p_grant_id for update;
  if not found then
    raise exception 'That agent does not exist.' using errcode = 'P0404';
  end if;
  if g.user_id <> auth.uid() and not public.is_owner() then
    raise exception 'Only the user who approved this agent, or an owner, can change it.' using errcode = '42501';
  end if;
  return g;
end;
$$;

create or replace function public.update_agent_capabilities(p_grant_id uuid, p_capabilities text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caps text[];
begin
  perform public._agent_grant_for_change(p_grant_id);
  caps := public._agent_caps(p_capabilities);
  update public.agent_grants set capabilities = caps where id = p_grant_id;
end;
$$;

/** Blocks the agent from its next call. Approving it again restores it. */
create or replace function public.revoke_agent(p_grant_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._agent_grant_for_change(p_grant_id);
  update public.agent_grants set revoked_at = coalesce(revoked_at, now()) where id = p_grant_id;
end;
$$;

/** The caller's agents, or everyone's for an owner, active ones first. */
create or replace function public.list_agents()
returns table (
  id uuid, user_id uuid, user_email text, client_id text, client_name text, capabilities text[],
  created_at timestamptz, last_used_at timestamptz, revoked_at timestamptz, calls_24h int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  everyone boolean;
begin
  perform public._require_human_admin();
  everyone := public.is_owner();
  return query
    select g.id, g.user_id, u.email::text, g.client_id, g.client_name, g.capabilities,
           g.created_at, g.last_used_at, g.revoked_at,
           (select count(*)::int from public.agent_calls c
             where c.grant_id = g.id and c.created_at > now() - interval '24 hours')
      from public.agent_grants g
      join auth.users u on u.id = g.user_id
     where everyone or g.user_id = auth.uid()
     order by g.revoked_at is not null, g.created_at desc;
end;
$$;

/** Records one MCP tool call for the calling agent (active grant only). Not rate counted. */
create or replace function public.log_agent_call(p_tool text, p_ok boolean, p_error text, p_ms int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  client  text := nullif(auth.jwt() ->> 'client_id', '');
  gid     uuid;
begin
  if client is not null then
    select id into gid from public.agent_grants
     where user_id = auth.uid() and client_id = client and revoked_at is null;
  end if;
  if gid is null then
    raise exception 'Only an approved AI agent can log its calls.' using errcode = '42501';
  end if;
  if char_length(coalesce(btrim(p_tool), '')) = 0 then
    raise exception 'The tool name is required.' using errcode = 'P0422';
  end if;
  insert into public.agent_calls (grant_id, tool, ok, error, ms)
  values (gid, left(btrim(p_tool), 100), coalesce(p_ok, false),
          nullif(left(btrim(p_error), 500), ''), case when p_ms is not null then greatest(p_ms, 0) end);
end;
$$;

-- ── Locks: agents never manage admins, and need 'leads' for leads ──────

alter function public.list_admins() rename to list_admins_v2;
alter function public.set_admin_role(uuid, text) rename to set_admin_role_v2;
alter function public.set_admin_role_by_email(text, text) rename to set_admin_role_by_email_v2;
alter function public.remove_admin(uuid) rename to remove_admin_v2;
alter function public.update_lead(uuid, text, text) rename to update_lead_v2;

/** Every admin with their email (owner only). Never an agent. */
create or replace function public.list_admins()
returns table (user_id uuid, email text, role text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_human_admin();
  return query select * from public.list_admins_v2();
end;
$$;

/** Grants or changes a role. The last owner can't be demoted. Never an agent. */
create or replace function public.set_admin_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_human_admin();
  perform public.set_admin_role_v2(p_user_id, p_role);
end;
$$;

/** Grants a role to an existing account by email; returns its user id. Never an agent. */
create or replace function public.set_admin_role_by_email(p_email text, p_role text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_human_admin();
  return public.set_admin_role_by_email_v2(p_email, p_role);
end;
$$;

/** Removes admin access (the account itself stays). The last owner stays. Never an agent. */
create or replace function public.remove_admin(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_human_admin();
  perform public.remove_admin_v2(p_user_id);
end;
$$;

create or replace function public.update_lead(p_id uuid, p_status text, p_notes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_capability('leads');
  perform public.update_lead_v2(p_id, p_status, p_notes);
end;
$$;

-- Agents see leads only with 'leads', and the queue, revisions and admins only with an active grant.
create policy "agents need leads" on public.leads
  as restrictive for select to authenticated
  using ((select auth.jwt() ->> 'client_id') is null or (select public._agent_has('leads')));
create policy "agents need a grant" on public.publish_queue
  as restrictive for select to authenticated
  using ((select auth.jwt() ->> 'client_id') is null or (select public._agent_has('draft')));
create policy "agents need a grant" on public.revisions
  as restrictive for select to authenticated
  using ((select auth.jwt() ->> 'client_id') is null or (select public._agent_has('draft')));
create policy "agents need a grant" on public.admins
  as restrictive for select to authenticated
  using ((select auth.jwt() ->> 'client_id') is null or (select public._agent_has('draft')));

-- ── Grants ──────────────────────────────────────────────────────────────

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._actor()', 'public._agent_caps(text[])', 'public._require_human_admin()',
    'public._require_capability(text)', 'public._agent_grant_for_change(uuid)',
    'public.list_admins_v2()', 'public.set_admin_role_v2(uuid, text)',
    'public.set_admin_role_by_email_v2(text, text)', 'public.remove_admin_v2(uuid)',
    'public.update_lead_v2(uuid, text, text)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;

  foreach f in array array[
    'public._agent_has(text)', 'public.agent_context()',
    'public.grant_agent(text, text, text[])', 'public.update_agent_capabilities(uuid, text[])',
    'public.revoke_agent(uuid)', 'public.list_agents()', 'public.log_agent_call(text, boolean, text, int)',
    'public.list_admins()', 'public.set_admin_role(uuid, text)',
    'public.set_admin_role_by_email(text, text)', 'public.remove_admin(uuid)',
    'public.update_lead(uuid, text, text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
