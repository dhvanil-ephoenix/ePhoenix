-- MCP phase 1: versioning. Every change can be compared and reverted, from the admin or an AI agent.
--
--   * revisions becomes the one history table: every draft save, publish, schedule, discard,
--     delete (with a copy of what was deleted), restore and media change is a numbered version
--     (seq, per entity). Nothing is ever trimmed.
--   * changesets group the changes an agent (or an admin) makes for one task, so the whole batch
--     can be reverted at once. A revert is itself a changeset, so it can be reverted too.
--   * Agents (tokens with a client_id claim) are checked with _require_capability() from
--     20261120100000_agents.sql on every write; they may not overwrite or publish someone
--     else's open draft, and can ask for "only if nobody changed it since version N".
--   * Media is soft-deleted (deleted_at) so a delete can be undone; the file is moved to the
--     private media-archive bucket by the caller and moved back on restore.
--
-- Write functions are wrapped with the usual pattern (rename the old one to _…_v1, revoke it,
-- define the new one). New parameters have defaults, so existing callers keep working.

-- ── Changesets ───────────────────────────────────────────────────────────

create table public.changesets (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  status       text not null default 'open' check (status in ('open', 'closed', 'reverted')),
  created_by   uuid references auth.users (id) on delete set null,
  client_id    text,
  via          text not null check (via in ('admin', 'mcp')),
  reverts      uuid references public.changesets (id) on delete set null,
  reverted_by  uuid references public.changesets (id) on delete set null,
  created_at   timestamptz not null default now(),
  closed_at    timestamptz
);

comment on table public.changesets is 'A named batch of changes (one task), revertable as a whole.';

create index changesets_created_idx on public.changesets (created_at desc);

alter table public.changesets enable row level security;
create policy "admins read changesets" on public.changesets
  for select to authenticated using ((select public.is_admin()));
create policy "agents need a grant to read changesets" on public.changesets
  as restrictive for select to authenticated
  using ((select auth.jwt() ->> 'client_id') is null or public._agent_has('draft'));
revoke insert, update, delete, truncate on public.changesets from anon, authenticated;
grant select on public.changesets to authenticated;

-- ── revisions: every version, numbered per entity ────────────────────────

alter table public.revisions
  add column seq            int,
  add column event          text,
  add column changeset_id   uuid references public.changesets (id) on delete set null,
  add column client_id      text,
  add column restored_from  uuid references public.revisions (id) on delete set null;

update public.revisions r
   set seq = s.n,
       event = case when r.action = 'delete' then 'deleted' else 'published' end
  from (select id, row_number() over (partition by entity_type, entity_key order by created_at, id) as n
          from public.revisions) s
 where s.id = r.id;

alter table public.revisions
  alter column seq set not null,
  alter column event set not null,
  add constraint revisions_event_check check (event in (
    'baseline', 'draft', 'published', 'scheduled', 'discarded', 'deleted', 'restored',
    'media_created', 'media_updated', 'media_deleted', 'media_restored'));

alter table public.revisions drop constraint revisions_via_check;
alter table public.revisions add constraint revisions_via_check check (via in ('admin', 'schedule', 'mcp'));

create unique index revisions_entity_seq_idx on public.revisions (entity_type, entity_key, seq);
create index revisions_changeset_idx on public.revisions (changeset_id, created_at) where changeset_id is not null;

comment on column public.revisions.seq is 'Version number of the entity (1, 2, 3 …); never reused.';
comment on column public.revisions.payload is
  'The content of this version. For a delete: a copy of what was deleted. For media: the media row.';

-- ── publish_queue: who wrote the open draft, and in which changeset ──────

alter table public.publish_queue
  add column updated_by      uuid,
  add column updated_client  text,
  add column changeset_id    uuid references public.changesets (id) on delete set null;

update public.publish_queue set updated_by = created_by where updated_by is null;

-- ── media: soft delete, so a delete can be undone ────────────────────────

alter table public.media add column deleted_at timestamptz;
create index media_deleted_idx on public.media (deleted_at) where deleted_at is not null;

-- ── Internal helpers ─────────────────────────────────────────────────────

-- The keys of a row that make up an entity's payload (the shape save_draft stores).
create or replace function public._pick(p_row jsonb, p_keys text[])
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when p_row is null then null
              else coalesce((select jsonb_object_agg(k, p_row -> k) from unnest(p_keys) k where p_row ? k),
                            '{}'::jsonb)
         end;
$$;

/**
 * The live content of an entity in payload shape, or null when it is not live. The same shape
 * save_draft accepts, so a deleted item can be restored from it (versioning_test.sql proves
 * _validate_payload accepts it for every type).
 */
create or replace function public._live_payload(p_type text, p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r     jsonb;
  tbl   text;
  keys  text[];
begin
  case p_type
    when 'site_settings' then
      select to_jsonb(s) into r from public.site_settings s where s.id = 1;
      return public._pick(r, array['name', 'tagline', 'description', 'contact', 'socials', 'seo', 'theme',
                                   'analytics', 'lead_recipient', 'logo_media_id', 'og_image_media_id']);
    when 'global' then
      select g.data into r from public.globals g where g.key = p_key;
      return r;
    when 'redirect' then
      select jsonb_build_object('target_path', d.target_path, 'status', d.status) into r
        from public.redirects d where d.source_path = p_key;
      return r;
    else
      null;
  end case;

  if not public._is_uuid(p_key) then
    return null;
  end if;
  case p_type
    when 'page'             then tbl := 'pages';              keys := array['path', 'title', 'seo', 'sections'];
    when 'testimonial'      then tbl := 'testimonials';       keys := array['quote', 'author', 'role', 'company', 'avatar_media_id', 'rating', 'sort', 'published'];
    when 'faq'              then tbl := 'faqs';               keys := array['question', 'answer', 'sort', 'published'];
    when 'client'           then tbl := 'clients';            keys := array['name', 'logo_media_id', 'url', 'sort', 'published'];
    when 'stat'             then tbl := 'stats';              keys := array['value', 'label', 'sort', 'published'];
    when 'team_member'      then tbl := 'team_members';       keys := array['name', 'role', 'photo_media_id', 'bio', 'linkedin', 'sort', 'published'];
    when 'author'           then tbl := 'authors';            keys := array['slug', 'name', 'bio', 'avatar_media_id', 'same_as', 'published'];
    when 'service_category' then tbl := 'service_categories'; keys := array['slug', 'name', 'description', 'sort', 'published'];
    when 'tag'              then tbl := 'tags';               keys := array['slug', 'name', 'published'];
    when 'service'          then tbl := 'services';           keys := array['slug', 'category_id', 'title', 'summary', 'seo', 'sections', 'industry_ids', 'sort', 'published'];
    when 'industry'         then tbl := 'industries';         keys := array['slug', 'name', 'summary', 'seo', 'sections', 'sort', 'published'];
    when 'case_study'       then tbl := 'case_studies';       keys := array['slug', 'title', 'client_name', 'summary', 'cover_media_id', 'facts', 'sections', 'service_ids', 'industry_ids', 'published_at', 'seo', 'published'];
    when 'post'             then tbl := 'posts';              keys := array['slug', 'title', 'excerpt', 'cover_media_id', 'author_id', 'body', 'tag_ids', 'service_ids', 'industry_ids', 'published_at', 'seo', 'published'];
    when 'section_template' then tbl := 'section_templates';  keys := array['name', 'sections'];
    else
      return null;
  end case;
  execute format('select to_jsonb(t) from public.%I t where t.id = $1', tbl) into r using p_key::uuid;
  return public._pick(r, keys);
end;
$$;

-- A media row as a version payload.
create or replace function public._media_payload(p_media_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('path', m.path, 'alt', m.alt, 'width', m.width, 'height', m.height,
                            'mime', m.mime, 'bytes', m.bytes, 'deleted', m.deleted_at is not null)
    from public.media m where m.id = p_media_id;
$$;

-- Admin-only reads: agents need an active grant (no rate counting).
create or replace function public._require_read()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_admin();
  if not public._agent_has('draft') then
    raise exception 'This agent has no access. Approve it again from the admin.' using errcode = '42501';
  end if;
end;
$$;

-- Serialises version numbers (and conflict checks) for one entity within a transaction.
create or replace function public._lock_entity(p_type text, p_key text)
returns void
language sql
volatile
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtext('rev:' || p_type || ':' || p_key));
$$;

create or replace function public._latest_seq(p_type text, p_key text)
returns int
language sql
stable
set search_path = ''
as $$
  select coalesce(max(r.seq), 0) from public.revisions r where r.entity_type = p_type and r.entity_key = p_key;
$$;

/**
 * Makes p_id the changeset of this transaction's changes (or none when null). It must be open
 * and belong to the caller (same user and same agent).
 */
create or replace function public._use_changeset(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  a   record;
  cs  public.changesets;
begin
  if p_id is null then
    perform set_config('ephoenix.changeset_id', '', true);
    return;
  end if;
  select * into a from public._actor();
  select * into cs from public.changesets where id = p_id;
  if not found then
    raise exception 'That changeset does not exist.' using errcode = 'P0404';
  end if;
  if cs.status <> 'open' then
    raise exception 'That changeset is %; begin a new one.', cs.status using errcode = 'P0409';
  end if;
  if cs.created_by is distinct from a.user_id or cs.client_id is distinct from a.client_id then
    raise exception 'That changeset belongs to someone else.' using errcode = '42501';
  end if;
  perform set_config('ephoenix.changeset_id', p_id::text, true);
end;
$$;

-- "user@example.com" or "user@example.com via Claude", for messages and history.
create or replace function public._actor_name(p_user_id uuid, p_client_id text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select u.email::text from auth.users u where u.id = p_user_id), 'someone')
         || case when p_client_id is null then ''
                 else ' via ' || coalesce((select g.client_name from public.agent_grants g
                                            where g.user_id = p_user_id and g.client_id = p_client_id),
                                          'an AI agent')
            end;
$$;

/**
 * Agents may only act on open drafts they wrote themselves (same user and agent). Admins in the
 * admin panel are not restricted, as before.
 */
create or replace function public._check_draft_owner(q public.publish_queue)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a record;
begin
  select * into a from public._actor();
  if a.client_id is null then
    return;
  end if;
  if q.updated_by is distinct from a.user_id or q.updated_client is distinct from a.client_id then
    raise exception 'This item has an open draft by % (last saved %). Ask them to publish or discard it first.',
      public._actor_name(q.updated_by, q.updated_client), to_char(q.updated_at, 'YYYY-MM-DD HH24:MI "UTC"')
      using errcode = 'P0409';
  end if;
end;
$$;

-- The permission a write to this entity type needs on top of draft/publish/delete.
create or replace function public._require_entity_capability(p_type text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_type in ('site_settings', 'global', 'redirect') then
    perform public._require_capability('settings');
  end if;
end;
$$;

-- ── Version numbers and authorship, filled on every insert ───────────────

create or replace function public._revisions_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  a   record;
  cs  text;
begin
  perform public._lock_entity(new.entity_type, new.entity_key);
  new.seq := public._latest_seq(new.entity_type, new.entity_key) + 1;
  if new.event is null then
    new.event := case when new.action = 'delete' then 'deleted' else 'published' end;
  end if;
  if new.via <> 'schedule' then
    select * into a from public._actor();
    new.created_by := coalesce(new.created_by, a.user_id);
    new.client_id := coalesce(new.client_id, a.client_id);
    if a.client_id is not null then
      new.via := 'mcp';
    end if;
  end if;
  cs := nullif(current_setting('ephoenix.changeset_id', true), '');
  new.changeset_id := coalesce(new.changeset_id, cs::uuid);
  return new;
end;
$$;

create trigger revisions_fill
  before insert on public.revisions
  for each row execute function public._revisions_fill();

-- IndexNow is for content that went live, not for drafts and other events.
drop trigger revisions_indexnow on public.revisions;
create trigger revisions_indexnow
  after insert on public.revisions
  for each row when (new.event = 'published')
  execute function public._indexnow_on_revision();

-- ── Publishing, rewrapped ────────────────────────────────────────────────

-- Applies a queue item; a delete keeps a copy of what it deleted.
create or replace function public._apply_publish(p_queue_id uuid, p_via text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q       public.publish_queue;
  tags    text[];
  before  jsonb;
begin
  select * into q from public.publish_queue where id = p_queue_id for update;
  if not found then
    raise exception 'Nothing to publish: the draft no longer exists.' using errcode = 'P0404';
  end if;
  if q.status not in ('draft', 'scheduled') then
    raise exception 'This change is already %.', q.status using errcode = 'P0409';
  end if;

  perform public._validate_payload(q.entity_type, q.entity_key, q.action, q.payload);
  if q.action = 'delete' then
    before := public._live_payload(q.entity_type, q.entity_key);
  end if;
  tags := public._apply_entity(q);

  insert into public.revisions (queue_id, entity_type, entity_key, action, payload, label, via, event,
                                created_by, client_id, changeset_id)
  values (q.id, q.entity_type, q.entity_key, q.action,
          case when q.action = 'delete' then coalesce(before, '{}'::jsonb) else q.payload end,
          q.label, p_via, case when q.action = 'delete' then 'deleted' else 'published' end,
          case when p_via = 'schedule' then q.updated_by end,
          case when p_via = 'schedule' then q.updated_client end,
          coalesce(nullif(current_setting('ephoenix.changeset_id', true), '')::uuid, q.changeset_id));

  update public.publish_queue
     set status = 'published', published_at = now(), error = null, publish_at = null, cron_job = null
   where id = q.id;

  if q.cron_job is not null then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = q.cron_job;
  end if;
  delete from public.preview_tokens where queue_id = q.id;

  perform public._revalidate(tags);
end;
$$;

revoke execute on function public._apply_publish(uuid, text) from public, anon, authenticated;

alter function public.save_draft(text, text, jsonb, text, text) rename to _save_draft_v1;
revoke execute on function public._save_draft_v1(text, text, jsonb, text, text) from public, anon, authenticated;

/**
 * Saves the open draft of an entity and records it as a new version.
 *   p_changeset_id: the caller's open changeset, if any.
 *   p_expected_seq: refuse when the entity's latest version is not this one (someone changed it).
 * Agents need "draft" (+ "delete" for a delete, + "settings" for settings, globals and redirects)
 * and may not overwrite an open draft someone else wrote.
 */
create or replace function public.save_draft(
  p_entity_type text,
  p_entity_key text,
  p_payload jsonb,
  p_action text default 'upsert',
  p_label text default null,
  p_changeset_id uuid default null,
  p_expected_seq int default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a        record;
  q        public.publish_queue;
  qid      uuid;
  latest   int;
begin
  perform public._require_capability('draft');
  perform public._require_entity_capability(p_entity_type);
  if p_action = 'delete' then
    perform public._require_capability('delete');
  end if;
  perform public._use_changeset(p_changeset_id);
  select * into a from public._actor();

  perform public._lock_entity(p_entity_type, p_entity_key);
  if p_expected_seq is not null then
    latest := public._latest_seq(p_entity_type, p_entity_key);
    if latest <> p_expected_seq then
      raise exception 'This item changed since you read it (now version %, you had %). Read it again.',
        latest, p_expected_seq using errcode = 'P0409';
    end if;
  end if;

  select * into q from public.publish_queue
   where entity_type = p_entity_type and entity_key = p_entity_key and status in ('draft', 'scheduled');
  if found then
    perform public._check_draft_owner(q);
  end if;

  qid := public._save_draft_v1(p_entity_type, p_entity_key, p_payload, p_action, p_label);

  update public.publish_queue
     set updated_by = a.user_id,
         updated_client = a.client_id,
         changeset_id = case
           when q.id is not null and q.updated_by is not distinct from a.user_id
                and q.updated_client is not distinct from a.client_id
             then coalesce(p_changeset_id, changeset_id)
           else p_changeset_id
         end
   where id = qid
  returning * into q;

  insert into public.revisions (queue_id, entity_type, entity_key, action, payload, label, via, event)
  values (qid, q.entity_type, q.entity_key, q.action, q.payload, q.label, a.via, 'draft');
  return qid;
end;
$$;

alter function public.apply_publish(uuid) rename to _apply_publish_admin_v1;
revoke execute on function public._apply_publish_admin_v1(uuid) from public, anon, authenticated;

/** Publishes an open draft now. A delete needs "delete"; anything else needs "publish". */
create or replace function public.apply_publish(p_queue_id uuid, p_changeset_id uuid default null)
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
  if not found then
    raise exception 'Nothing to publish: the draft no longer exists.' using errcode = 'P0404';
  end if;
  perform public._require_capability(case when q.action = 'delete' then 'delete' else 'publish' end);
  perform public._require_entity_capability(q.entity_type);
  perform public._check_draft_owner(q);
  perform public._use_changeset(p_changeset_id);
  select * into a from public._actor();
  perform public._apply_publish(p_queue_id, a.via);
end;
$$;

alter function public.schedule_publish(uuid, timestamptz) rename to _schedule_publish_v1;
revoke execute on function public._schedule_publish_v1(uuid, timestamptz) from public, anon, authenticated;

create or replace function public.schedule_publish(
  p_queue_id uuid, p_at timestamptz, p_changeset_id uuid default null
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  q    public.publish_queue;
  a    record;
  at_  timestamptz;
begin
  select * into q from public.publish_queue where id = p_queue_id;
  if not found or q.status not in ('draft', 'scheduled') then
    raise exception 'Only an open draft can be scheduled.' using errcode = 'P0409';
  end if;
  perform public._require_capability(case when q.action = 'delete' then 'delete' else 'publish' end);
  perform public._require_entity_capability(q.entity_type);
  perform public._check_draft_owner(q);
  perform public._use_changeset(p_changeset_id);
  select * into a from public._actor();
  at_ := public._schedule_publish_v1(p_queue_id, p_at);
  update public.publish_queue set changeset_id = coalesce(p_changeset_id, changeset_id)
   where id = p_queue_id
  returning * into q;
  insert into public.revisions (queue_id, entity_type, entity_key, action, payload, label, via, event)
  values (q.id, q.entity_type, q.entity_key, q.action, q.payload,
          left('Scheduled for ' || to_char(at_ at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"')
               || coalesce(': ' || q.label, ''), 200),
          a.via, 'scheduled');
  return at_;
end;
$$;

alter function public.unschedule_publish(uuid) rename to _unschedule_publish_v1;
revoke execute on function public._unschedule_publish_v1(uuid) from public, anon, authenticated;

create or replace function public.unschedule_publish(p_queue_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q public.publish_queue;
begin
  select * into q from public.publish_queue where id = p_queue_id;
  if not found or q.status <> 'scheduled' then
    raise exception 'This change is not scheduled.' using errcode = 'P0409';
  end if;
  perform public._require_capability('publish');
  perform public._check_draft_owner(q);
  perform public._unschedule_publish_v1(p_queue_id);
end;
$$;

alter function public.discard_draft(uuid) rename to _discard_draft_v1;
revoke execute on function public._discard_draft_v1(uuid) from public, anon, authenticated;

/** Throws an open draft away; its content stays in the history as a "discarded" version. */
create or replace function public.discard_draft(p_queue_id uuid, p_changeset_id uuid default null)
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
  if not found or q.status not in ('draft', 'scheduled') then
    raise exception 'Only an open draft can be discarded.' using errcode = 'P0409';
  end if;
  perform public._require_capability('draft');
  perform public._check_draft_owner(q);
  perform public._use_changeset(p_changeset_id);
  select * into a from public._actor();
  perform public._discard_draft_v1(p_queue_id);
  insert into public.revisions (queue_id, entity_type, entity_key, action, payload, label, via, event)
  values (q.id, q.entity_type, q.entity_key, q.action, q.payload,
          left('Discarded: ' || coalesce(q.label, q.entity_type), 200), a.via, 'discarded');
end;
$$;

alter function public.create_preview_token(uuid) rename to _create_preview_token_v1;
revoke execute on function public._create_preview_token_v1(uuid) from public, anon, authenticated;

create or replace function public.create_preview_token(p_queue_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_read();
  return public._create_preview_token_v1(p_queue_id);
end;
$$;

-- ── Redirects made by a changed page or slug are versioned too ───────────

alter function public.record_redirect(text, text) rename to _record_redirect_v1;
revoke execute on function public._record_redirect_v1(text, text) from public, anon, authenticated;

create or replace function public.record_redirect(p_old text, p_new text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a        record;
  cs       text;
  gone     jsonb;
  chained  text[];
  src      text;
begin
  if p_old is null or p_new is null or p_old = p_new then
    return;
  end if;
  select * into a from public._actor();
  -- These redirects follow from a page or slug change; they are versioned but not part of the
  -- caller's changeset (reverting the change puts the page back, and a page wins over a redirect).
  cs := current_setting('ephoenix.changeset_id', true);
  perform set_config('ephoenix.changeset_id', '', true);
  gone := public._live_payload('redirect', p_new);
  select coalesce(array_agg(d.source_path), '{}') into chained
    from public.redirects d where d.target_path = p_old;

  perform public._record_redirect_v1(p_old, p_new);

  if gone is not null then
    insert into public.revisions (entity_type, entity_key, action, payload, label, via, event)
    values ('redirect', p_new, 'delete', gone, left('Redirect removed: ' || p_new, 200), a.via, 'deleted');
  end if;
  foreach src in array chained || p_old loop
    -- A redirect the move removed (it would have shadowed the new path) is recorded above.
    continue when public._live_payload('redirect', src) is null;
    insert into public.revisions (entity_type, entity_key, action, payload, label, via, event)
    values ('redirect', src, 'upsert', public._live_payload('redirect', src),
            left('Redirect: ' || src || ' → ' || p_new, 200), a.via, 'published');
  end loop;
  perform set_config('ephoenix.changeset_id', coalesce(cs, ''), true);
end;
$$;

revoke execute on function public.record_redirect(text, text) from public, anon, authenticated;

-- ── Media: versioned, soft-deleted, restorable ───────────────────────────

drop policy "anyone reads media" on public.media;
create policy "anyone reads live media" on public.media
  for select to anon, authenticated
  using (deleted_at is null or (select public.is_admin()));

alter function public.register_media(text, int, int, text, int, text) rename to _register_media_v1;
revoke execute on function public._register_media_v1(text, int, int, text, int, text) from public, anon, authenticated;

create or replace function public.register_media(
  p_path text, p_width int, p_height int, p_mime text, p_bytes int, p_alt text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a    record;
  mid  uuid;
begin
  perform public._require_capability('draft');
  select * into a from public._actor();
  mid := public._register_media_v1(p_path, p_width, p_height, p_mime, p_bytes, p_alt);
  insert into public.revisions (entity_type, entity_key, action, payload, label, via, event)
  values ('media', mid::text, 'upsert', public._media_payload(mid), left('Image: ' || btrim(p_alt), 200),
          a.via, 'media_created');
  return mid;
end;
$$;

alter function public.update_media_alt(uuid, text) rename to _update_media_alt_v1;
revoke execute on function public._update_media_alt_v1(uuid, text) from public, anon, authenticated;

create or replace function public.update_media_alt(p_media_id uuid, p_alt text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
begin
  perform public._require_capability('draft');
  select * into a from public._actor();
  perform public._update_media_alt_v1(p_media_id, p_alt);
  insert into public.revisions (entity_type, entity_key, action, payload, label, via, event)
  values ('media', p_media_id::text, 'upsert', public._media_payload(p_media_id),
          left('Image: ' || btrim(p_alt), 200), a.via, 'media_updated');
end;
$$;

/**
 * Soft-deletes a media item nothing uses and returns its Storage path; the caller moves the file
 * from "media" to the private "media-archive" bucket (same path), so the delete can be undone.
 */
create or replace function public.delete_media(p_media_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  a  record;
  p  text;
begin
  perform public._require_capability('delete');
  select * into a from public._actor();
  if exists (select 1 from public.media_usage(p_media_id)) then
    raise exception 'This image is in use. Remove it from those places first.' using errcode = 'P0409';
  end if;
  update public.media set deleted_at = now()
   where id = p_media_id and deleted_at is null
  returning path into p;
  if p is null then
    raise exception 'That media item does not exist.' using errcode = 'P0404';
  end if;
  insert into public.revisions (entity_type, entity_key, action, payload, label, via, event)
  values ('media', p_media_id::text, 'delete', public._media_payload(p_media_id),
          left('Image deleted: ' || p, 200), a.via, 'media_deleted');
  perform public._revalidate(array['media']);
  return p;
end;
$$;

/** Undoes a media delete and returns its Storage path; the caller moves the file back to "media". */
create or replace function public.restore_media(p_media_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  a  record;
  p  text;
begin
  perform public._require_capability('delete');
  select * into a from public._actor();
  update public.media set deleted_at = null
   where id = p_media_id and deleted_at is not null
  returning path into p;
  if p is null then
    raise exception 'That image is not deleted.' using errcode = 'P0404';
  end if;
  insert into public.revisions (entity_type, entity_key, action, payload, label, via, event)
  values ('media', p_media_id::text, 'upsert', public._media_payload(p_media_id),
          left('Image restored: ' || p, 200), a.via, 'media_restored');
  perform public._revalidate(array['media']);
  return p;
end;
$$;

-- Storage: agents need "draft" to upload and "delete" to delete or archive files. The private
-- media-archive bucket keeps deleted images so they can be restored.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media-archive', 'media-archive', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy "admins upload media objects" on storage.objects;
drop policy "admins update media objects" on storage.objects;
drop policy "admins delete media objects" on storage.objects;

create policy "admins upload media objects" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and (select public.is_admin()) and (select public._agent_has('draft')));
create policy "admins update media objects" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (select public.is_admin()) and (select public._agent_has('delete')))
  with check (bucket_id in ('media', 'media-archive') and (select public.is_admin())
              and (select public._agent_has('delete')));
create policy "admins delete media objects" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (select public.is_admin()) and (select public._agent_has('delete')));

create policy "admins read archived media" on storage.objects
  for select to authenticated
  using (bucket_id = 'media-archive' and (select public.is_admin()) and (select public._agent_has('draft')));
create policy "admins archive media" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media-archive' and (select public.is_admin()) and (select public._agent_has('delete')));
create policy "admins move archived media" on storage.objects
  for update to authenticated
  using (bucket_id = 'media-archive' and (select public.is_admin()) and (select public._agent_has('delete')))
  with check (bucket_id in ('media', 'media-archive') and (select public.is_admin())
              and (select public._agent_has('delete')));
create policy "admins remove archived media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media-archive' and (select public.is_admin()) and (select public._agent_has('delete')));

-- ── Changesets ───────────────────────────────────────────────────────────

/** Opens a changeset for the caller; pass its id to every change that belongs to the task. */
create or replace function public.begin_changeset(p_title text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a    record;
  cid  uuid;
begin
  perform public._require_capability('draft');
  if p_title is null or char_length(btrim(p_title)) not between 1 and 200 then
    raise exception 'Give the changeset a title (up to 200 characters).' using errcode = 'P0422';
  end if;
  select * into a from public._actor();
  insert into public.changesets (title, created_by, client_id, via)
  values (btrim(p_title), a.user_id, a.client_id, a.via)
  returning id into cid;
  return cid;
end;
$$;

create or replace function public.close_changeset(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_capability('draft');
  perform public._use_changeset(p_id);
  update public.changesets set status = 'closed', closed_at = now() where id = p_id;
end;
$$;

create or replace function public.list_changesets(p_limit int default 50, p_before timestamptz default null)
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
     where p_before is null or c.created_at < p_before
     order by c.created_at desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

/**
 * One changeset and the items it touched: for each, the version before the changeset (null when
 * the item did not exist) and the last version in it.
 */
create or replace function public.get_changeset(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cs  public.changesets;
begin
  perform public._require_read();
  select * into cs from public.changesets where id = p_id;
  if not found then
    raise exception 'That changeset does not exist.' using errcode = 'P0404';
  end if;
  return jsonb_build_object(
    'id', cs.id, 'title', cs.title, 'status', cs.status, 'via', cs.via,
    'created_by', cs.created_by, 'created_by_name', public._actor_name(cs.created_by, cs.client_id),
    'client_id', cs.client_id, 'reverts', cs.reverts, 'reverted_by', cs.reverted_by,
    'created_at', cs.created_at, 'closed_at', cs.closed_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'entity_type', t.entity_type, 'entity_key', t.entity_key, 'label', t.label,
               'events', t.events, 'first_seq', t.first_seq, 'last_seq', t.last_seq,
               'before_revision_id', (select b.id from public.revisions b
                                       where b.entity_type = t.entity_type and b.entity_key = t.entity_key
                                         and b.seq < t.first_seq
                                       order by b.seq desc limit 1),
               'after_revision_id', t.last_id)
             order by t.first_at)
        from (select r.entity_type, r.entity_key,
                     (array_agg(r.label order by r.seq desc))[1] as label,
                     jsonb_agg(r.event order by r.seq) as events,
                     min(r.seq) as first_seq, max(r.seq) as last_seq, min(r.created_at) as first_at,
                     (array_agg(r.id order by r.seq desc))[1] as last_id
                from public.revisions r
               where r.changeset_id = cs.id
               group by r.entity_type, r.entity_key) t), '[]'::jsonb));
end;
$$;

-- ── Versions: list, read, restore ────────────────────────────────────────

create or replace function public.list_versions(
  p_entity_type text, p_entity_key text, p_limit int default 50, p_before_seq int default null
)
returns table (
  id uuid, seq int, event text, action text, label text, via text, created_at timestamptz,
  created_by uuid, created_by_name text, client_id text, changeset_id uuid, restored_from uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_read();
  return query
    select r.id, r.seq, r.event, r.action, r.label, r.via, r.created_at, r.created_by,
           public._actor_name(r.created_by, r.client_id), r.client_id, r.changeset_id, r.restored_from
      from public.revisions r
     where r.entity_type = p_entity_type and r.entity_key = p_entity_key
       and (p_before_seq is null or r.seq < p_before_seq)
     order by r.seq desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

create or replace function public.get_version(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.revisions;
begin
  perform public._require_read();
  select * into r from public.revisions where id = p_id;
  if not found then
    raise exception 'That version does not exist.' using errcode = 'P0404';
  end if;
  return jsonb_build_object(
    'id', r.id, 'entity_type', r.entity_type, 'entity_key', r.entity_key, 'seq', r.seq,
    'event', r.event, 'action', r.action, 'label', r.label, 'via', r.via, 'created_at', r.created_at,
    'created_by', r.created_by, 'created_by_name', public._actor_name(r.created_by, r.client_id),
    'client_id', r.client_id, 'changeset_id', r.changeset_id, 'restored_from', r.restored_from,
    'payload', r.payload);
end;
$$;

/**
 * Brings a version back. Content: its payload becomes the open draft ("deleted" and "discarded"
 * versions hold the content that was removed); with p_mode 'publish' it also goes live.
 * Media: a deleted image is restored (the caller moves the file back), otherwise its alt text is
 * set back. Returns the queue id (content) or the media id.
 */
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
                           left('Restore v' || r.seq || ': ' || coalesce(r.label, r.entity_type), 200),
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

create or replace function public.restore_revision(p_revision_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.restore_version(p_revision_id, 'draft', null);
end;
$$;

/** Items whose latest version is a delete and that are not live, newest first; media included. */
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
    select l.id, l.entity_type, l.entity_key, l.seq, l.label, l.created_at, l.created_by,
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

/**
 * Reverts everything a changeset did, as one new changeset ("Revert: …"), in one transaction.
 * For each item it touched, the item goes back to how it was live just before the changeset (or is
 * deleted, if it did not exist then); open drafts the changeset left are discarded. Fails, changing
 * nothing, when someone else changed one of the items afterwards. p_mode 'publish' publishes the
 * result; 'draft' leaves it as drafts to review. Returns the new changeset's id.
 */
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
          perform public.delete_media(mid);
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
                               left('Revert to v' || before_rev.seq || ': ' || coalesce(before_rev.label, item.entity_type), 200),
                               new_cs);
    end if;
    queued := queued || qid;
  end loop;

  if p_mode = 'publish' then
    foreach qid in array queued loop
      perform public._apply_publish(qid, a.via);
    end loop;
  end if;

  update public.changesets set status = 'reverted', reverted_by = new_cs, closed_at = coalesce(closed_at, now())
   where id = cs.id;
  update public.changesets set status = 'closed', closed_at = now() where id = new_cs;
  return new_cs;
end;
$$;

-- ── Baseline: the content that is live today becomes version 1 of each item ──

insert into public.revisions (entity_type, entity_key, action, payload, label, via, event)
select e.entity_type, e.entity_key, 'upsert', e.payload, left(e.label, 200), 'admin', 'baseline'
  from (
    select 'site_settings' as entity_type, 'singleton' as entity_key,
           public._live_payload('site_settings', 'singleton') as payload, 'Site settings' as label
     where exists (select 1 from public.site_settings)
    union all
    select 'global', g.key, g.data, initcap(replace(g.key, '_', ' ')) from public.globals g
    union all
    select 'redirect', d.source_path, public._live_payload('redirect', d.source_path),
           'Redirect: ' || d.source_path || ' → ' || d.target_path from public.redirects d
    union all
    select 'page', p.id::text, public._live_payload('page', p.id::text), 'Page: ' || p.title from public.pages p
    union all
    select 'testimonial', t.id::text, public._live_payload('testimonial', t.id::text), 'Testimonial: ' || t.author from public.testimonials t
    union all
    select 'faq', f.id::text, public._live_payload('faq', f.id::text), 'FAQ: ' || f.question from public.faqs f
    union all
    select 'client', c.id::text, public._live_payload('client', c.id::text), 'Client: ' || c.name from public.clients c
    union all
    select 'stat', s.id::text, public._live_payload('stat', s.id::text), 'Stat: ' || s.label from public.stats s
    union all
    select 'team_member', m.id::text, public._live_payload('team_member', m.id::text), 'Team member: ' || m.name from public.team_members m
    union all
    select 'author', au.id::text, public._live_payload('author', au.id::text), 'Author: ' || au.name from public.authors au
    union all
    select 'service_category', sc.id::text, public._live_payload('service_category', sc.id::text), 'Service category: ' || sc.name from public.service_categories sc
    union all
    select 'tag', tg.id::text, public._live_payload('tag', tg.id::text), 'Tag: ' || tg.name from public.tags tg
    union all
    select 'service', sv.id::text, public._live_payload('service', sv.id::text), 'Service: ' || sv.title from public.services sv
    union all
    select 'industry', i.id::text, public._live_payload('industry', i.id::text), 'Industry: ' || i.name from public.industries i
    union all
    select 'case_study', cs.id::text, public._live_payload('case_study', cs.id::text), 'Case study: ' || cs.title from public.case_studies cs
    union all
    select 'post', po.id::text, public._live_payload('post', po.id::text), 'Post: ' || po.title from public.posts po
    union all
    select 'section_template', st.id::text, public._live_payload('section_template', st.id::text), 'Template: ' || st.name from public.section_templates st
    union all
    select 'media', md.id::text, public._media_payload(md.id), 'Image: ' || md.alt from public.media md
  ) e
 where not exists (select 1 from public.revisions r where r.entity_type = e.entity_type and r.entity_key = e.entity_key);

-- ── Grants ───────────────────────────────────────────────────────────────

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._pick(jsonb, text[])', 'public._live_payload(text, text)', 'public._media_payload(uuid)',
    'public._require_read()', 'public._lock_entity(text, text)', 'public._latest_seq(text, text)',
    'public._use_changeset(uuid)', 'public._actor_name(uuid, text)',
    'public._check_draft_owner(public.publish_queue)', 'public._require_entity_capability(text)',
    'public._revisions_fill()'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'public.save_draft(text, text, jsonb, text, text, uuid, int)',
    'public.apply_publish(uuid, uuid)',
    'public.schedule_publish(uuid, timestamptz, uuid)',
    'public.unschedule_publish(uuid)',
    'public.discard_draft(uuid, uuid)',
    'public.create_preview_token(uuid)',
    'public.restore_revision(uuid)',
    'public.register_media(text, int, int, text, int, text)',
    'public.update_media_alt(uuid, text)',
    'public.delete_media(uuid)',
    'public.restore_media(uuid)',
    'public.begin_changeset(text)',
    'public.close_changeset(uuid)',
    'public.list_changesets(int, timestamptz)',
    'public.get_changeset(uuid)',
    'public.list_versions(text, text, int, int)',
    'public.get_version(uuid)',
    'public.restore_version(uuid, text, uuid)',
    'public.list_deleted(text, int)',
    'public.revert_changeset(uuid, text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
