-- Recently deleted names each item. A delete's own label is generic ("Delete: FAQs", "Revert:
-- delete faq"), so list_deleted now returns the label of the item's last version before the delete
-- ("FAQ: Do you sign NDAs?"), falling back to the delete's label when there is none.

create or replace function public.list_deleted(p_entity_type text default null, p_limit int default 100)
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
     limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;
