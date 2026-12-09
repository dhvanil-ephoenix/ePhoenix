-- Exact paging for the history feed and the changeset list. Paging by created_at alone could skip
-- rows that share the boundary timestamp (a revert writes several versions in one transaction,
-- with one now()). The cursor is now (created_at, id): pass the last row's created_at and id.

drop function public.list_recent_versions(int, timestamptz, text);

create function public.list_recent_versions(
  p_limit int default 50, p_before timestamptz default null, p_entity_type text default null,
  p_before_id uuid default null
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
     where (p_before is null
            or (p_before_id is null and r.created_at < p_before)
            or (p_before_id is not null and (r.created_at, r.id) < (p_before, p_before_id)))
       and (p_entity_type is null or r.entity_type = p_entity_type)
     order by r.created_at desc, r.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

drop function public.list_changesets(int, timestamptz);

create function public.list_changesets(
  p_limit int default 50, p_before timestamptz default null, p_before_id uuid default null
)
returns table (
  id uuid, title text, status text, via text, created_by uuid, created_by_name text, client_id text,
  reverts uuid, reverted_by uuid, created_at timestamptz, closed_at timestamptz, changes int, items int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_read();
  return query
    select c.id, c.title, c.status, c.via, c.created_by, public._actor_name(c.created_by, c.client_id),
           c.client_id, c.reverts, c.reverted_by, c.created_at, c.closed_at,
           (select count(*)::int from public.revisions r where r.changeset_id = c.id),
           (select count(distinct (r.entity_type, r.entity_key))::int from public.revisions r
             where r.changeset_id = c.id)
      from public.changesets c
     where p_before is null
        or (p_before_id is null and c.created_at < p_before)
        or (p_before_id is not null and (c.created_at, c.id) < (p_before, p_before_id))
     order by c.created_at desc, c.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

revoke execute on function public.list_recent_versions(int, timestamptz, text, uuid) from public, anon;
revoke execute on function public.list_changesets(int, timestamptz, uuid) from public, anon;
grant execute on function public.list_recent_versions(int, timestamptz, text, uuid) to authenticated;
grant execute on function public.list_changesets(int, timestamptz, uuid) to authenticated;
