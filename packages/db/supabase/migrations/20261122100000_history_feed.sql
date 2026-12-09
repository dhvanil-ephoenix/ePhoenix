-- MCP phase 2: media changes can belong to a changeset, and a history feed across all items.
--
--   * register_media, update_media_alt, delete_media and restore_media take p_changeset_id (last,
--     default null), like the content functions, so an agent's image uploads and deletes are part
--     of its task and revert_changeset undoes them too.
--   * list_recent_versions: the newest versions of every item with who made them (the Publishing
--     screen's history and the agents' "what changed lately").

alter function public.register_media(text, int, int, text, int, text) rename to _register_media_v2;
revoke execute on function public._register_media_v2(text, int, int, text, int, text) from public, anon, authenticated;

create or replace function public.register_media(
  p_path text, p_width int, p_height int, p_mime text, p_bytes int, p_alt text,
  p_changeset_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_capability('draft');
  if p_changeset_id is not null then
    perform public._use_changeset(p_changeset_id);
  end if;
  return public._register_media_v2(p_path, p_width, p_height, p_mime, p_bytes, p_alt);
end;
$$;

alter function public.update_media_alt(uuid, text) rename to _update_media_alt_v2;
revoke execute on function public._update_media_alt_v2(uuid, text) from public, anon, authenticated;

create or replace function public.update_media_alt(p_media_id uuid, p_alt text, p_changeset_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_capability('draft');
  if p_changeset_id is not null then
    perform public._use_changeset(p_changeset_id);
  end if;
  perform public._update_media_alt_v2(p_media_id, p_alt);
end;
$$;

alter function public.delete_media(uuid) rename to _delete_media_v2;
revoke execute on function public._delete_media_v2(uuid) from public, anon, authenticated;

create or replace function public.delete_media(p_media_id uuid, p_changeset_id uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_capability('delete');
  if p_changeset_id is not null then
    perform public._use_changeset(p_changeset_id);
  end if;
  return public._delete_media_v2(p_media_id);
end;
$$;

alter function public.restore_media(uuid) rename to _restore_media_v2;
revoke execute on function public._restore_media_v2(uuid) from public, anon, authenticated;

create or replace function public.restore_media(p_media_id uuid, p_changeset_id uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_capability('delete');
  if p_changeset_id is not null then
    perform public._use_changeset(p_changeset_id);
  end if;
  return public._restore_media_v2(p_media_id);
end;
$$;

-- Without p_changeset_id they keep the transaction's changeset (set by restore_version or
-- revert_changeset when they call these), so an image change inside a revert belongs to it.

/** The newest versions of all items (or one entity type), with who made them. */
create or replace function public.list_recent_versions(
  p_limit int default 50, p_before timestamptz default null, p_entity_type text default null
)
returns table (
  id uuid, entity_type text, entity_key text, seq int, event text, action text, label text, via text,
  created_at timestamptz, created_by uuid, created_by_name text, client_id text, changeset_id uuid,
  restored_from uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_read();
  return query
    select r.id, r.entity_type, r.entity_key, r.seq, r.event, r.action, r.label, r.via, r.created_at,
           r.created_by, public._actor_name(r.created_by, r.client_id), r.client_id, r.changeset_id,
           r.restored_from
      from public.revisions r
     where (p_before is null or r.created_at < p_before)
       and (p_entity_type is null or r.entity_type = p_entity_type)
     order by r.created_at desc, r.id
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.register_media(text, int, int, text, int, text, uuid)',
    'public.update_media_alt(uuid, text, uuid)',
    'public.delete_media(uuid, uuid)',
    'public.restore_media(uuid, uuid)',
    'public.list_recent_versions(int, timestamptz, text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
