-- revert_changeset: an image that was deleted before the changeset and restored in it is deleted
-- again by the revert (found by the MCP regression test: reverting a revert that restored an image
-- left it live). It is deleted last, with the other images, once the content using it is reverted.

create or replace function public.revert_changeset(p_id uuid, p_mode text default 'draft')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  cs         public.changesets;
  a          record;
  new_cs     uuid;
  item       record;
  before_rev public.revisions;
  target     jsonb;
  live       jsonb;
  q          public.publish_queue;
  qid        uuid;
  conflicts  text[] := '{}';
  queued     uuid[] := '{}';
  mid        uuid;
  media_gone uuid[] := '{}';
begin
  if p_mode not in ('draft', 'publish') then
    raise exception 'Revert as "draft" or "publish".' using errcode = 'P0422';
  end if;
  perform public._require_capability('draft');
  if p_mode = 'publish' then
    perform public._require_capability('publish');
  end if;
  select * into cs from public.changesets where id = p_id for update;
  if not found then
    raise exception 'That changeset does not exist.' using errcode = 'P0404';
  end if;
  if cs.status = 'reverted' then
    raise exception 'That changeset is already reverted.' using errcode = 'P0409';
  end if;

  -- Nobody else may have changed an item after the changeset did.
  for item in
    select r.entity_type, r.entity_key, max(r.seq) as last_seq, min(r.seq) as first_seq,
           (array_agg(r.label order by r.seq desc))[1] as label
      from public.revisions r where r.changeset_id = p_id
     group by r.entity_type, r.entity_key
  loop
    if exists (select 1 from public.revisions x
                where x.entity_type = item.entity_type and x.entity_key = item.entity_key
                  and x.seq > item.last_seq and x.changeset_id is distinct from p_id) then
      conflicts := conflicts || coalesce(item.label, item.entity_type || ' ' || item.entity_key);
    end if;
  end loop;
  if cardinality(conflicts) > 0 then
    raise exception 'These items changed after the changeset, so it was not reverted: %.',
      array_to_string(conflicts, '; ') using errcode = 'P0409';
  end if;

  select * into a from public._actor();
  insert into public.changesets (title, created_by, client_id, via, reverts)
  values (left('Revert: ' || cs.title, 200), a.user_id, a.client_id, a.via, cs.id)
  returning id into new_cs;
  perform set_config('ephoenix.changeset_id', new_cs::text, true);

  for item in
    select r.entity_type, r.entity_key, min(r.seq) as first_seq, min(r.created_at) as first_at
      from public.revisions r where r.changeset_id = p_id
     group by r.entity_type, r.entity_key
     order by min(r.created_at) desc
  loop
    -- The last version that shows how the item was before the changeset.
    select * into before_rev from public.revisions b
     where b.entity_type = item.entity_type and b.entity_key = item.entity_key and b.seq < item.first_seq
       and b.event in ('baseline', 'published', 'deleted', 'media_created', 'media_updated',
                       'media_deleted', 'media_restored')
     order by b.seq desc limit 1;

    if item.entity_type = 'media' then
      mid := item.entity_key::uuid;
      if before_rev.id is null then
        -- Uploaded in the changeset: delete it again (unless something now uses it).
        if exists (select 1 from public.media m where m.id = mid and m.deleted_at is null) then
          media_gone := media_gone || mid;
        end if;
      else
        if (before_rev.payload ->> 'deleted')::boolean is distinct from true
           and exists (select 1 from public.media m where m.id = mid and m.deleted_at is not null) then
          perform public.restore_media(mid);
        elsif (before_rev.payload ->> 'deleted')::boolean is true
           and exists (select 1 from public.media m where m.id = mid and m.deleted_at is null) then
          -- It was deleted before the changeset (which restored it): delete it again, last.
          media_gone := media_gone || mid;
        end if;
        if before_rev.payload ->> 'alt' is distinct from (select m.alt from public.media m where m.id = mid) then
          perform public.update_media_alt(mid, before_rev.payload ->> 'alt');
        end if;
      end if;
      continue;
    end if;

    -- Open drafts the changeset left behind go first.
    select * into q from public.publish_queue
     where entity_type = item.entity_type and entity_key = item.entity_key and status in ('draft', 'scheduled');
    if found and q.changeset_id = p_id then
      perform public.discard_draft(q.id, new_cs);
    end if;

    target := case
      when before_rev.id is null or before_rev.event = 'deleted' then null
      else before_rev.payload
    end;
    live := public._live_payload(item.entity_type, item.entity_key);
    if target is not distinct from live then
      continue;
    end if;
    if target is null then
      qid := public.save_draft(item.entity_type, item.entity_key, '{}'::jsonb, 'delete',
                               left('Revert: delete ' || item.entity_type, 200), new_cs);
    else
      qid := public.save_draft(item.entity_type, item.entity_key, target, 'upsert',
                               left('Revert to v' || before_rev.seq || ': ' || regexp_replace(coalesce(before_rev.label, item.entity_type), '^((Revert to v[0-9]+|Restore v[0-9]+|Revert|Discarded|Delete): )+', ''), 200),
                               new_cs);
    end if;
    queued := queued || qid;
  end loop;

  if p_mode = 'publish' then
    foreach qid in array queued loop
      perform public._apply_publish(qid, a.via);
    end loop;
  end if;

  -- Images the changeset uploaded go last, once the content using them is reverted. As drafts
  -- the content is still live, so an image still in use stays (it can be deleted later).
  foreach mid in array media_gone loop
    if p_mode = 'publish' or not exists (select 1 from public.media_usage(mid)) then
      perform public.delete_media(mid);
    end if;
  end loop;

  update public.changesets set status = 'reverted', reverted_by = new_cs, closed_at = coalesce(closed_at, now())
   where id = cs.id;
  update public.changesets set status = 'closed', closed_at = now() where id = new_cs;
  return new_cs;
end;
$$;
