-- Fixes from the MCP live test (2026-11-18):
--   * revert_changeset could not undo "upload an image and use it on a page": the image delete ran
--     before the page revert was published, so the image was still in use. Images the changeset
--     uploaded are now deleted last (as drafts, an image still in use stays).
--   * Restore and revert labels no longer nest ("Revert to v5: Revert to v1: …").
--   * unschedule_publish records a version and can join a changeset.
--   * rename_agent: an admin can give an agent a distinguishing name (they all register as
--     "Claude Code (…)").
--   * list_deleted pages with p_offset.

create or replace function public.restore_version(
  p_revision_id uuid, p_mode text default 'draft', p_changeset_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r    public.revisions;
  qid  uuid;
  mid  uuid;
begin
  if p_mode not in ('draft', 'publish') then
    raise exception 'Restore as "draft" or "publish".' using errcode = 'P0422';
  end if;
  perform public._require_read();
  select * into r from public.revisions where id = p_revision_id;
  if not found then
    raise exception 'That version does not exist.' using errcode = 'P0404';
  end if;

  if r.entity_type = 'media' then
    mid := r.entity_key::uuid;
    perform public._use_changeset(p_changeset_id);
    if exists (select 1 from public.media m where m.id = mid and m.deleted_at is not null) then
      perform public.restore_media(mid);
    end if;
    if r.payload ->> 'alt' is not null
       and r.payload ->> 'alt' is distinct from (select m.alt from public.media m where m.id = mid) then
      perform public.update_media_alt(mid, r.payload ->> 'alt');
    end if;
    return mid;
  end if;

  if r.payload is null or r.payload = '{}'::jsonb then
    raise exception 'Version % has no content to restore.', r.seq using errcode = 'P0422';
  end if;
  qid := public.save_draft(r.entity_type, r.entity_key, r.payload, 'upsert',
                           left('Restore v' || r.seq || ': ' || regexp_replace(coalesce(r.label, r.entity_type), '^((Revert to v[0-9]+|Restore v[0-9]+|Revert|Discarded|Delete): )+', ''), 200),
                           p_changeset_id);
  update public.revisions
     set event = 'restored', restored_from = r.id
   where id = (select x.id from public.revisions x
                where x.entity_type = r.entity_type and x.entity_key = r.entity_key
                order by x.seq desc limit 1);
  if p_mode = 'publish' then
    perform public.apply_publish(qid, p_changeset_id);
  end if;
  return qid;
end;
$$;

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

drop function public.unschedule_publish(uuid);

create function public.unschedule_publish(p_queue_id uuid, p_changeset_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q  public.publish_queue;
  a  record;
begin
  select * into q from public.publish_queue where id = p_queue_id;
  if not found or q.status <> 'scheduled' then
    raise exception 'This change is not scheduled.' using errcode = 'P0409';
  end if;
  perform public._require_capability('publish');
  perform public._check_draft_owner(q);
  perform public._use_changeset(p_changeset_id);
  select * into a from public._actor();
  perform public._unschedule_publish_v1(p_queue_id);
  insert into public.revisions (queue_id, entity_type, entity_key, action, payload, label, via, event)
  values (q.id, q.entity_type, q.entity_key, q.action, q.payload,
          left('Unscheduled: ' || coalesce(q.label, q.entity_type), 200), a.via, 'draft');
end;
$$;

/** Renames an agent (its own user or an owner; human sessions only). */
create or replace function public.rename_agent(p_grant_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._agent_grant_for_change(p_grant_id);
  if p_name is null or char_length(btrim(p_name)) not between 1 and 200 then
    raise exception 'Give the agent a name (up to 200 characters).' using errcode = 'P0422';
  end if;
  update public.agent_grants set client_name = btrim(p_name) where id = p_grant_id;
end;
$$;

drop function public.list_deleted(text, int);

create function public.list_deleted(
  p_entity_type text default null, p_limit int default 100, p_offset int default 0
)
returns table (
  revision_id uuid, entity_type text, entity_key text, seq int, label text, deleted_at timestamptz,
  deleted_by uuid, deleted_by_name text, client_id text, changeset_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_read();
  return query
    select l.id, l.entity_type, l.entity_key, l.seq,
           coalesce((select p.label from public.revisions p
                      where p.entity_type = l.entity_type and p.entity_key = l.entity_key
                        and p.seq < l.seq and p.action = 'upsert' and p.label is not null
                      order by p.seq desc limit 1),
                    l.label),
           l.created_at, l.created_by,
           public._actor_name(l.created_by, l.client_id), l.client_id, l.changeset_id
      from (select distinct on (r.entity_type, r.entity_key) r.*
              from public.revisions r
             where p_entity_type is null or r.entity_type = p_entity_type
             order by r.entity_type, r.entity_key, r.seq desc) l
     where l.event in ('deleted', 'media_deleted')
       and l.payload <> '{}'::jsonb
       and (case when l.entity_type = 'media'
                 then exists (select 1 from public.media m where m.id::text = l.entity_key and m.deleted_at is not null)
                 else public._live_payload(l.entity_type, l.entity_key) is null end)
     order by l.created_at desc
     limit least(greatest(coalesce(p_limit, 100), 1), 500)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.unschedule_publish(uuid, uuid)', 'public.rename_agent(uuid, text)',
    'public.list_deleted(text, int, int)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
