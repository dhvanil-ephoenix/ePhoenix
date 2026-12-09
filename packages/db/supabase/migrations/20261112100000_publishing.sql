-- Phase 1: roles, media, globals, redirects and the publishing engine.
--
-- Access model (same as core):
--   * Live tables are public-read (RLS) and have NO write grants for anon or
--     authenticated. The only writers are the security definer functions
--     below, each of which checks is_admin() or is_owner() first.
--   * Content changes go through publish_queue: save_draft() stores the
--     payload, apply_publish() is the only function that writes live rows.
--     Every applied payload is kept in revisions (restore_revision()).
--   * After a publish the public site is told which cache tags to drop:
--     pg_net POSTs {tags} to the Vault secret revalidate_url with the header
--     x-revalidate-secret (Vault revalidate_secret). Nothing polls.
--   * Scheduled publishing is one pg_cron job per item that removes itself
--     after it runs.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- ── Roles ────────────────────────────────────────────────────────────────

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins where user_id = (select auth.uid()) and role = 'owner'
  );
$$;

revoke execute on function public.is_owner() from public;
grant execute on function public.is_owner() to anon, authenticated;

-- ── Shared validation helpers (internal) ─────────────────────────────────

-- Same rule as hrefSchema in @ephoenix/content: a site path or an https URL.
create or replace function public.is_safe_href(v text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select v is not null
     and (
       (char_length(v) <= 200 and v ~ '^/(?!/)[a-z0-9/-]*$')
       or (char_length(v) <= 2000 and v ~ '^https://[^[:space:]/?#]+[^[:space:]]*$')
     );
$$;

-- An internal path only (redirect sources and targets).
create or replace function public.is_internal_path(v text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select v is not null and char_length(v) <= 200 and v ~ '^/(?!/)[a-z0-9/-]*$';
$$;

create or replace function public.is_hex_color(v text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select v is not null and v ~* '^#[0-9a-f]{6}$';
$$;

-- The first string under an "href" or "url" key (any depth) that is not a
-- safe link, or null when every link is safe.
create or replace function public.first_unsafe_href(doc jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  with recursive walk(key, val) as (
    select null::text, doc
    union all
    select coalesce(o.key, w.key), coalesce(o.value, a.value)
    from walk w
    left join lateral jsonb_each(case when jsonb_typeof(w.val) = 'object' then w.val end) o on true
    left join lateral jsonb_array_elements(case when jsonb_typeof(w.val) = 'array' then w.val end) a on true
    where jsonb_typeof(w.val) in ('object', 'array')
      and (o.key is not null or a.value is not null)
  )
  select val #>> '{}'
  from walk
  where jsonb_typeof(val) = 'string'
    and key in ('href', 'url')
    and not public.is_safe_href(val #>> '{}')
  limit 1;
$$;

revoke execute on function public.is_safe_href(text) from public, anon, authenticated;
revoke execute on function public.is_internal_path(text) from public, anon, authenticated;
revoke execute on function public.is_hex_color(text) from public, anon, authenticated;
revoke execute on function public.first_unsafe_href(jsonb) from public, anon, authenticated;

-- ── media ────────────────────────────────────────────────────────────────

create table public.media (
  id          uuid primary key default gen_random_uuid(),
  path        text not null unique
                check (path ~ '^[a-z0-9][a-z0-9/_.-]*$' and char_length(path) <= 300 and path !~ '\.\.'),
  width       int not null check (width between 1 and 20000),
  height      int not null check (height between 1 and 20000),
  mime        text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif')),
  bytes       int not null check (bytes between 1 and 10485760),
  alt         text not null check (char_length(btrim(alt)) between 1 and 300),
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

comment on table public.media is 'Uploaded images (Storage bucket "media"). Alt text is required.';

create index media_created_idx on public.media (created_at desc);

alter table public.media enable row level security;
create policy "anyone reads media" on public.media for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.media from anon, authenticated;
grant select on public.media to anon, authenticated;

-- Public-read bucket; writes only for admins. Size and type are enforced by
-- Storage itself.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "admins read media objects" on storage.objects
  for select to authenticated
  using (bucket_id = 'media' and (select public.is_admin()));
create policy "admins upload media objects" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and (select public.is_admin()));
create policy "admins update media objects" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (select public.is_admin()))
  with check (bucket_id = 'media' and (select public.is_admin()));
create policy "admins delete media objects" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (select public.is_admin()));

-- ── site_settings: logo, OG image, SEO; theme without font ───────────────

alter table public.site_settings
  add column logo_media_id      uuid references public.media (id) on delete restrict,
  add column og_image_media_id  uuid references public.media (id) on delete restrict,
  add column seo                jsonb not null
    default '{"title_template": "%s | {name}", "default_description": null, "twitter_handle": null}'::jsonb
    check (jsonb_typeof(seo) = 'object');

update public.site_settings set theme = theme - 'font' where theme ? 'font';

-- contact.address becomes structured (schema.org PostalAddress parts).
update public.site_settings
   set contact = jsonb_set(contact, '{address}', jsonb_build_object(
         'street', contact ->> 'address', 'locality', null, 'region', null,
         'postal_code', null, 'country', null, 'formatted', contact ->> 'address'))
 where jsonb_typeof(contact -> 'address') = 'string';

-- ── globals ──────────────────────────────────────────────────────────────

create table public.globals (
  key         text primary key check (key in ('header_nav', 'footer')),
  data        jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at  timestamptz not null default now()
);

comment on table public.globals is 'Site-wide blocks (header_nav, footer), shaped by globalSchemas in @ephoenix/content.';

create trigger globals_touch
  before update on public.globals
  for each row execute function public.touch_updated_at();

alter table public.globals enable row level security;
create policy "anyone reads globals" on public.globals for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.globals from anon, authenticated;
grant select on public.globals to anon, authenticated;

-- ── redirects ────────────────────────────────────────────────────────────

create table public.redirects (
  source_path  text primary key check (public.is_internal_path(source_path) and source_path <> '/'),
  target_path  text not null check (public.is_internal_path(target_path)),
  status       smallint not null default 301 check (status in (301, 308)),
  created_at   timestamptz not null default now(),
  check (source_path <> target_path)
);

comment on table public.redirects is 'Permanent redirects for moved pages (read by the public site proxy).';

alter table public.redirects enable row level security;
create policy "anyone reads redirects" on public.redirects for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.redirects from anon, authenticated;
grant select on public.redirects to anon, authenticated;

-- ── Publishing tables ────────────────────────────────────────────────────

create table public.publish_queue (
  id            uuid primary key default gen_random_uuid(),
  entity_type   text not null check (entity_type in ('site_settings', 'global', 'redirect')),
  entity_key    text not null check (char_length(entity_key) between 1 and 200),
  action        text not null default 'upsert' check (action in ('upsert', 'delete')),
  payload       jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  label         text check (char_length(label) <= 200),
  status        text not null default 'draft'
                  check (status in ('draft', 'scheduled', 'published', 'discarded')),
  publish_at    timestamptz,
  cron_job      text,
  error         text,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  published_at  timestamptz,
  check (status <> 'scheduled' or publish_at is not null)
);

-- One open draft per entity: saving again updates the same row.
create unique index publish_queue_open_key on public.publish_queue (entity_type, entity_key)
  where status in ('draft', 'scheduled');
create index publish_queue_status_idx on public.publish_queue (status, updated_at desc);

create trigger publish_queue_touch
  before update on public.publish_queue
  for each row execute function public.touch_updated_at();

create table public.revisions (
  id           uuid primary key default gen_random_uuid(),
  queue_id     uuid references public.publish_queue (id) on delete set null,
  entity_type  text not null,
  entity_key   text not null,
  action       text not null,
  payload      jsonb not null,
  label        text,
  via          text not null check (via in ('admin', 'schedule')),
  created_by   uuid,
  created_at   timestamptz not null default now()
);

create index revisions_entity_idx on public.revisions (entity_type, entity_key, created_at desc);
create index revisions_created_idx on public.revisions (created_at desc);

create table public.preview_tokens (
  token_hash  text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  queue_id    uuid not null references public.publish_queue (id) on delete cascade,
  expires_at  timestamptz not null default now() + interval '30 minutes',
  created_at  timestamptz not null default now()
);

create index preview_tokens_expiry_idx on public.preview_tokens (expires_at);

do $$
declare
  t text;
begin
  foreach t in array array['publish_queue', 'revisions', 'preview_tokens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', t);
  end loop;
end;
$$;

create policy "admins read the queue" on public.publish_queue
  for select to authenticated using ((select public.is_admin()));
create policy "admins read revisions" on public.revisions
  for select to authenticated using ((select public.is_admin()));
grant select on public.publish_queue, public.revisions to authenticated;
-- preview_tokens: no policies at all; only security definer functions touch it.
revoke all on public.preview_tokens from authenticated;

-- ── Internal: payload validation ─────────────────────────────────────────

-- Raises P0422 with a readable message when a payload can't be published.
-- Detailed shape checks run in the admin (Zod, @ephoenix/content); this is
-- the database's last line: types, required keys, colours and links.
create or replace function public._validate_payload(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  bad   text;
  c     text;
begin
  bad := public.first_unsafe_href(p_payload);
  if bad is not null then
    raise exception 'Links must be a site path such as /contact or an https:// URL (check "%").', bad
      using errcode = 'P0422';
  end if;

  if p_type = 'site_settings' then
    if p_key <> 'singleton' or p_action <> 'upsert' then
      raise exception 'Site settings can only be updated.' using errcode = 'P0422';
    end if;
    if char_length(btrim(coalesce(p_payload ->> 'name', ''))) not between 1 and 120 then
      raise exception 'Site name is required (at most 120 characters).' using errcode = 'P0422';
    end if;
    if jsonb_typeof(p_payload -> 'contact') is distinct from 'object'
       or jsonb_typeof(p_payload -> 'socials') is distinct from 'array'
       or jsonb_typeof(p_payload -> 'theme') is distinct from 'object'
       or jsonb_typeof(p_payload -> 'seo') is distinct from 'object' then
      raise exception 'Site settings need contact, socials, theme and seo.' using errcode = 'P0422';
    end if;
    if jsonb_typeof(p_payload -> 'contact' -> 'address') is distinct from 'object'
       or ((p_payload -> 'contact' -> 'address' ->> 'country') is not null
           and (p_payload -> 'contact' -> 'address' ->> 'country') !~ '^[A-Z]{2}$') then
      raise exception 'The address needs its parts (street, city, region, postal code, two-letter country).'
        using errcode = 'P0422';
    end if;
    foreach c in array array['primary', 'secondary', 'dark', 'tint'] loop
      if not public.is_hex_color(p_payload -> 'theme' ->> c) then
        raise exception 'Theme colour "%" must be a #rrggbb hex colour.', c using errcode = 'P0422';
      end if;
    end loop;
    if p_payload ? 'logo_media_id' and jsonb_typeof(p_payload -> 'logo_media_id') <> 'null'
       and not exists (select 1 from public.media m where m.id::text = p_payload ->> 'logo_media_id') then
      raise exception 'The chosen logo is not in the media library.' using errcode = 'P0422';
    end if;
    if p_payload ? 'og_image_media_id' and jsonb_typeof(p_payload -> 'og_image_media_id') <> 'null'
       and not exists (select 1 from public.media m where m.id::text = p_payload ->> 'og_image_media_id') then
      raise exception 'The chosen share image is not in the media library.' using errcode = 'P0422';
    end if;
  elsif p_type = 'global' then
    if p_key not in ('header_nav', 'footer') then
      raise exception 'Unknown global "%".', p_key using errcode = 'P0422';
    end if;
    if p_action <> 'upsert' then
      raise exception 'Globals can only be updated.' using errcode = 'P0422';
    end if;
    if p_key = 'header_nav' and (
         jsonb_typeof(p_payload -> 'items') is distinct from 'array'
         or jsonb_array_length(p_payload -> 'items') > 8
         or not (p_payload ? 'cta')) then
      raise exception 'The header needs at most 8 items and a cta (or null).' using errcode = 'P0422';
    end if;
    if p_key = 'footer' and (
         jsonb_typeof(p_payload -> 'columns') is distinct from 'array'
         or jsonb_array_length(p_payload -> 'columns') > 5
         or jsonb_typeof(p_payload -> 'legal') is distinct from 'array'
         or jsonb_typeof(p_payload -> 'showContact') is distinct from 'boolean'
         or jsonb_typeof(p_payload -> 'showSocials') is distinct from 'boolean'
         or jsonb_typeof(p_payload -> 'copyright') is distinct from 'string') then
      raise exception 'The footer needs columns (at most 5), legal links, both switches and a copyright line.'
        using errcode = 'P0422';
    end if;
  elsif p_type = 'redirect' then
    if not public.is_internal_path(p_key) or p_key = '/' then
      raise exception 'A redirect source must be a site path such as /old-page.' using errcode = 'P0422';
    end if;
    if p_action = 'upsert' and (
         not public.is_internal_path(p_payload ->> 'target_path')
         or p_payload ->> 'target_path' = p_key
         or coalesce((p_payload ->> 'status')::int, 301) not in (301, 308)) then
      raise exception 'A redirect needs a different site path as its target and status 301 or 308.'
        using errcode = 'P0422';
    end if;
  else
    raise exception 'Unknown entity type "%".', p_type using errcode = 'P0422';
  end if;
end;
$$;

revoke execute on function public._validate_payload(text, text, text, jsonb) from public, anon, authenticated;

-- ── Internal: revalidation ───────────────────────────────────────────────

-- POSTs {tags} to the public site's /api/revalidate. A missing secret (for
-- example before `pnpm --filter @ephoenix/db db:secrets` has run) skips the
-- call, so publishing never fails because the site is unreachable.
create or replace function public._revalidate(p_tags text[])
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  target  text;
  secret  text;
begin
  if p_tags is null or cardinality(p_tags) = 0 then
    return null;
  end if;
  select decrypted_secret into target from vault.decrypted_secrets where name = 'revalidate_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'revalidate_secret';
  if target is null or secret is null then
    return null;
  end if;
  return net.http_post(
    url := target,
    body := jsonb_build_object('tags', to_jsonb(p_tags)),
    headers := jsonb_build_object('content-type', 'application/json', 'x-revalidate-secret', secret),
    timeout_milliseconds := 10000
  );
end;
$$;

revoke execute on function public._revalidate(text[]) from public, anon, authenticated;

-- Cache tags a publish of each entity must drop on the public site.
create or replace function public._tags_for(p_type text, p_key text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'site_settings' then array['site-settings']
    when 'global' then array['global:' || p_key]
    when 'redirect' then array['redirects']
    else array[]::text[]
  end;
$$;

revoke execute on function public._tags_for(text, text) from public, anon, authenticated;

-- ── Internal: apply one queue item ───────────────────────────────────────

create or replace function public._apply_publish(p_queue_id uuid, p_via text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q  public.publish_queue;
  p  jsonb;
begin
  select * into q from public.publish_queue where id = p_queue_id for update;
  if not found then
    raise exception 'Nothing to publish: the draft no longer exists.' using errcode = 'P0404';
  end if;
  if q.status not in ('draft', 'scheduled') then
    raise exception 'This change is already %.', q.status using errcode = 'P0409';
  end if;

  perform public._validate_payload(q.entity_type, q.entity_key, q.action, q.payload);
  p := q.payload;

  if q.entity_type = 'site_settings' then
    update public.site_settings
       set name = btrim(p ->> 'name'),
           tagline = nullif(btrim(p ->> 'tagline'), ''),
           description = nullif(btrim(p ->> 'description'), ''),
           contact = p -> 'contact',
           socials = p -> 'socials',
           theme = p -> 'theme',
           seo = p -> 'seo',
           logo_media_id = nullif(p ->> 'logo_media_id', '')::uuid,
           og_image_media_id = nullif(p ->> 'og_image_media_id', '')::uuid
     where id = 1;
    if not found then
      insert into public.site_settings (id, name, tagline, description, contact, socials, theme, seo,
                                        logo_media_id, og_image_media_id)
      values (1, btrim(p ->> 'name'), nullif(btrim(p ->> 'tagline'), ''), nullif(btrim(p ->> 'description'), ''),
              p -> 'contact', p -> 'socials', p -> 'theme', p -> 'seo',
              nullif(p ->> 'logo_media_id', '')::uuid, nullif(p ->> 'og_image_media_id', '')::uuid);
    end if;
  elsif q.entity_type = 'global' then
    insert into public.globals (key, data) values (q.entity_key, p)
    on conflict (key) do update set data = excluded.data;
  elsif q.entity_type = 'redirect' then
    if q.action = 'delete' then
      delete from public.redirects where source_path = q.entity_key;
    else
      insert into public.redirects (source_path, target_path, status)
      values (q.entity_key, p ->> 'target_path', coalesce((p ->> 'status')::smallint, 301))
      on conflict (source_path) do update
        set target_path = excluded.target_path, status = excluded.status;
    end if;
  end if;

  insert into public.revisions (queue_id, entity_type, entity_key, action, payload, label, via, created_by)
  values (q.id, q.entity_type, q.entity_key, q.action, q.payload, q.label, p_via,
          coalesce(auth.uid(), q.created_by));

  update public.publish_queue
     set status = 'published', published_at = now(), error = null, publish_at = null, cron_job = null
   where id = q.id;

  if q.cron_job is not null then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = q.cron_job;
  end if;
  delete from public.preview_tokens where queue_id = q.id;

  perform public._revalidate(public._tags_for(q.entity_type, q.entity_key));
end;
$$;

revoke execute on function public._apply_publish(uuid, text) from public, anon, authenticated;

-- ── Public entry points (admin) ──────────────────────────────────────────

create or replace function public._require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public._require_admin() from public, anon, authenticated;

/** Saves (or updates) the one open draft for an entity. Live rows are untouched. */
create or replace function public.save_draft(
  p_entity_type text,
  p_entity_key text,
  p_payload jsonb,
  p_action text default 'upsert',
  p_label text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  qid uuid;
begin
  perform public._require_admin();
  if p_action not in ('upsert', 'delete') then
    raise exception 'Unknown action "%".', p_action using errcode = 'P0422';
  end if;
  perform public._validate_payload(p_entity_type, p_entity_key, p_action, coalesce(p_payload, '{}'::jsonb));

  update public.publish_queue
     set payload = coalesce(p_payload, '{}'::jsonb), action = p_action,
         label = coalesce(left(p_label, 200), label), error = null
   where entity_type = p_entity_type and entity_key = p_entity_key and status in ('draft', 'scheduled')
  returning id into qid;

  if qid is null then
    insert into public.publish_queue (entity_type, entity_key, action, payload, label)
    values (p_entity_type, p_entity_key, p_action, coalesce(p_payload, '{}'::jsonb), left(p_label, 200))
    returning id into qid;
  end if;
  return qid;
end;
$$;

/** Publish now. */
create or replace function public.apply_publish(p_queue_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_admin();
  perform public._apply_publish(p_queue_id, 'admin');
end;
$$;

/** Throws a draft away; the live content stays as it is. */
create or replace function public.discard_draft(p_queue_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_admin();
  update public.publish_queue
     set status = 'discarded', publish_at = null, cron_job = null
   where id = p_queue_id and status in ('draft', 'scheduled');
  if not found then
    raise exception 'Only an open draft can be discarded.' using errcode = 'P0409';
  end if;
  perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'publish-' || p_queue_id;
  delete from public.preview_tokens where queue_id = p_queue_id;
end;
$$;

-- Runs from the item's own pg_cron job, then removes that job.
create or replace function public._run_scheduled(p_queue_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform public._apply_publish(p_queue_id, 'schedule');
  exception when others then
    -- Back to an open draft with the reason, so an editor can fix and retry.
    update public.publish_queue
       set status = 'draft', publish_at = null, cron_job = null, error = sqlerrm
     where id = p_queue_id and status = 'scheduled';
  end;
  perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'publish-' || p_queue_id;
end;
$$;

revoke execute on function public._run_scheduled(uuid) from public, anon, authenticated;

/**
 * Publish later: one pg_cron job that fires at the given minute (UTC) and
 * removes itself. Times are rounded up to the next whole minute.
 */
create or replace function public.schedule_publish(p_queue_id uuid, p_at timestamptz)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  q     public.publish_queue;
  at_   timestamptz;
  utc   timestamp;
  job   text := 'publish-' || p_queue_id;
begin
  perform public._require_admin();
  select * into q from public.publish_queue where id = p_queue_id for update;
  if not found or q.status not in ('draft', 'scheduled') then
    raise exception 'Only an open draft can be scheduled.' using errcode = 'P0409';
  end if;
  if p_at is null or p_at < now() + interval '1 minute' then
    raise exception 'Pick a time at least a minute from now.' using errcode = 'P0422';
  end if;
  if p_at > now() + interval '1 year' then
    raise exception 'Pick a time within the next year.' using errcode = 'P0422';
  end if;
  perform public._validate_payload(q.entity_type, q.entity_key, q.action, q.payload);

  at_ := date_trunc('minute', p_at) + case when date_trunc('minute', p_at) < p_at then interval '1 minute' else interval '0' end;
  utc := at_ at time zone 'UTC';

  perform cron.unschedule(j.jobid) from cron.job j where j.jobname = job;
  perform cron.schedule(
    job,
    format('%s %s %s %s *', extract(minute from utc)::int, extract(hour from utc)::int,
           extract(day from utc)::int, extract(month from utc)::int),
    format('select public._run_scheduled(%L::uuid)', p_queue_id)
  );

  update public.publish_queue
     set status = 'scheduled', publish_at = at_, cron_job = job, error = null
   where id = p_queue_id;
  return at_;
end;
$$;

/** Moves a scheduled item back to draft and removes its job. */
create or replace function public.unschedule_publish(p_queue_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_admin();
  update public.publish_queue
     set status = 'draft', publish_at = null, cron_job = null
   where id = p_queue_id and status = 'scheduled';
  if not found then
    raise exception 'This change is not scheduled.' using errcode = 'P0409';
  end if;
  perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'publish-' || p_queue_id;
end;
$$;

/** Creates (or replaces) the open draft with a past revision's payload. */
create or replace function public.restore_revision(p_revision_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.revisions;
begin
  perform public._require_admin();
  select * into r from public.revisions where id = p_revision_id;
  if not found then
    raise exception 'That revision does not exist.' using errcode = 'P0404';
  end if;
  return public.save_draft(r.entity_type, r.entity_key, r.payload, r.action,
                           left('Restore: ' || coalesce(r.label, r.entity_type), 200));
end;
$$;

-- ── Preview ──────────────────────────────────────────────────────────────

/** A 30-minute preview token for one open draft. Only its sha256 is stored. */
create or replace function public.create_preview_token(p_queue_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  perform public._require_admin();
  if not exists (select 1 from public.publish_queue where id = p_queue_id and status in ('draft', 'scheduled')) then
    raise exception 'Only an open draft can be previewed.' using errcode = 'P0409';
  end if;
  delete from public.preview_tokens where expires_at < now();
  insert into public.preview_tokens (token_hash, queue_id)
  values (encode(extensions.digest(raw, 'sha256'), 'hex'), p_queue_id);
  return raw;
end;
$$;

/**
 * The draft a preview token was made for, and nothing else. An unknown or
 * expired token returns no rows (no error, so tokens can't be probed by
 * timing the error path).
 */
create or replace function public.preview_drafts(p_token text)
returns table (entity_type text, entity_key text, payload jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select q.entity_type, q.entity_key, q.payload
    from public.preview_tokens t
    join public.publish_queue q on q.id = t.queue_id
   where p_token ~ '^[0-9a-f]{64}$'
     and t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and t.expires_at > now()
     and q.status in ('draft', 'scheduled');
$$;

-- ── Redirect helper for slug changes ─────────────────────────────────────

/**
 * Records a 301 from an old path to its new path, for slug-change triggers
 * on content tables. Keeps the map chain-free: anything that pointed at the
 * old path now points straight at the new one, and a redirect that would
 * shadow the new path is removed.
 */
create or replace function public.record_redirect(p_old text, p_new text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_old is null or p_new is null or p_old = p_new then
    return;
  end if;
  if not public.is_internal_path(p_old) or not public.is_internal_path(p_new) or p_old = '/' then
    raise exception 'Redirects take site paths (% → %).', p_old, p_new using errcode = 'P0422';
  end if;
  delete from public.redirects where source_path = p_new;
  update public.redirects set target_path = p_new where target_path = p_old;
  insert into public.redirects (source_path, target_path, status) values (p_old, p_new, 301)
  on conflict (source_path) do update set target_path = excluded.target_path, status = 301;
  perform public._revalidate(array['redirects']);
end;
$$;

revoke execute on function public.record_redirect(text, text) from public, anon, authenticated;

-- ── Media library ────────────────────────────────────────────────────────

/** Where a media item is used (live rows and open drafts). */
create or replace function public.media_usage(p_media_id uuid)
returns table (entity_type text, entity_key text, label text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  needle text := p_media_id::text;
begin
  perform public._require_admin();
  return query
    select 'site_settings'::text, 'singleton'::text, 'Settings: logo'::text
      from public.site_settings s where s.logo_media_id = p_media_id
    union all
    select 'site_settings', 'singleton', 'Settings: share image'
      from public.site_settings s where s.og_image_media_id = p_media_id
    union all
    select 'global', g.key, 'Global: ' || g.key
      from public.globals g where position(needle in g.data::text) > 0
    union all
    select q.entity_type, q.entity_key, coalesce('Draft: ' || q.label, 'Draft: ' || q.entity_type)
      from public.publish_queue q
     where q.status in ('draft', 'scheduled') and position(needle in q.payload::text) > 0;
end;
$$;

/** Registers an uploaded file. The Storage object must already exist. */
create or replace function public.register_media(
  p_path text, p_width int, p_height int, p_mime text, p_bytes int, p_alt text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  mid uuid;
begin
  perform public._require_admin();
  if not exists (select 1 from storage.objects o where o.bucket_id = 'media' and o.name = p_path) then
    raise exception 'Upload the file before saving it to the library.' using errcode = 'P0422';
  end if;
  insert into public.media (path, width, height, mime, bytes, alt)
  values (p_path, p_width, p_height, p_mime, p_bytes, btrim(p_alt))
  returning id into mid;
  perform public._revalidate(array['media']);
  return mid;
end;
$$;

create or replace function public.update_media_alt(p_media_id uuid, p_alt text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_admin();
  update public.media set alt = btrim(p_alt) where id = p_media_id;
  if not found then
    raise exception 'That media item does not exist.' using errcode = 'P0404';
  end if;
  perform public._revalidate(array['media']);
end;
$$;

/**
 * Deletes a media row that nothing uses and returns its Storage path, so the
 * caller can remove the file. Refuses while the item is in use.
 */
create or replace function public.delete_media(p_media_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  p text;
begin
  perform public._require_admin();
  if exists (select 1 from public.media_usage(p_media_id)) then
    raise exception 'This image is in use. Remove it from those places first.' using errcode = 'P0409';
  end if;
  delete from public.media where id = p_media_id returning path into p;
  if p is null then
    raise exception 'That media item does not exist.' using errcode = 'P0404';
  end if;
  perform public._revalidate(array['media']);
  return p;
end;
$$;

-- ── Users and roles (owner only) ─────────────────────────────────────────

create or replace function public._require_owner()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'Only an owner can manage users.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public._require_owner() from public, anon, authenticated;

create or replace function public.list_admins()
returns table (user_id uuid, email text, role text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_owner();
  return query
    select a.user_id, u.email::text, a.role, a.created_at, u.last_sign_in_at
      from public.admins a
      join auth.users u on u.id = a.user_id
     order by a.created_at;
end;
$$;

/** Grants or changes a role. The last owner can't be demoted. */
create or replace function public.set_admin_role(p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_owner();
  if p_role not in ('owner', 'editor') then
    raise exception 'Role must be owner or editor.' using errcode = 'P0422';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'That user does not exist.' using errcode = 'P0404';
  end if;
  if p_role = 'editor'
     and exists (select 1 from public.admins where user_id = p_user_id and role = 'owner')
     and (select count(*) from public.admins where role = 'owner') = 1 then
    raise exception 'Keep at least one owner.' using errcode = 'P0409';
  end if;
  insert into public.admins (user_id, role) values (p_user_id, p_role)
  on conflict (user_id) do update set role = excluded.role;
end;
$$;

/** Grants a role to an existing account by email; returns its user id. */
create or replace function public.set_admin_role_by_email(p_email text, p_role text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
begin
  perform public._require_owner();
  select id into uid from auth.users where lower(email) = lower(btrim(p_email));
  if uid is null then
    raise exception 'No account uses that email.' using errcode = 'P0404';
  end if;
  perform public.set_admin_role(uid, p_role);
  return uid;
end;
$$;

/** Removes admin access (the account itself stays). The last owner stays. */
create or replace function public.remove_admin(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_owner();
  if exists (select 1 from public.admins where user_id = p_user_id and role = 'owner')
     and (select count(*) from public.admins where role = 'owner') = 1 then
    raise exception 'Keep at least one owner.' using errcode = 'P0409';
  end if;
  delete from public.admins where user_id = p_user_id;
  if not found then
    raise exception 'That user is not an admin.' using errcode = 'P0404';
  end if;
end;
$$;

-- ── Vault secrets (service role only; used by scripts/sync-secrets.mjs) ──

create or replace function public.upsert_vault_secret(p_name text, p_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
begin
  if p_name not in ('revalidate_url', 'revalidate_secret') then
    raise exception 'Unknown secret "%".', p_name using errcode = 'P0422';
  end if;
  select id into sid from vault.secrets where name = p_name;
  if sid is null then
    perform vault.create_secret(p_value, p_name);
  else
    perform vault.update_secret(sid, p_value);
  end if;
end;
$$;

-- ── Grants ───────────────────────────────────────────────────────────────

revoke execute on function public.save_draft(text, text, jsonb, text, text) from public, anon;
revoke execute on function public.apply_publish(uuid) from public, anon;
revoke execute on function public.discard_draft(uuid) from public, anon;
revoke execute on function public.schedule_publish(uuid, timestamptz) from public, anon;
revoke execute on function public.unschedule_publish(uuid) from public, anon;
revoke execute on function public.restore_revision(uuid) from public, anon;
revoke execute on function public.create_preview_token(uuid) from public, anon;
revoke execute on function public.media_usage(uuid) from public, anon;
revoke execute on function public.register_media(text, int, int, text, int, text) from public, anon;
revoke execute on function public.update_media_alt(uuid, text) from public, anon;
revoke execute on function public.delete_media(uuid) from public, anon;
revoke execute on function public.list_admins() from public, anon;
revoke execute on function public.set_admin_role(uuid, text) from public, anon;
revoke execute on function public.remove_admin(uuid) from public, anon;
revoke execute on function public.set_admin_role_by_email(text, text) from public, anon;
grant execute on function public.save_draft(text, text, jsonb, text, text) to authenticated;
grant execute on function public.apply_publish(uuid) to authenticated;
grant execute on function public.discard_draft(uuid) to authenticated;
grant execute on function public.schedule_publish(uuid, timestamptz) to authenticated;
grant execute on function public.unschedule_publish(uuid) to authenticated;
grant execute on function public.restore_revision(uuid) to authenticated;
grant execute on function public.create_preview_token(uuid) to authenticated;
grant execute on function public.media_usage(uuid) to authenticated;
grant execute on function public.register_media(text, int, int, text, int, text) to authenticated;
grant execute on function public.update_media_alt(uuid, text) to authenticated;
grant execute on function public.delete_media(uuid) to authenticated;
grant execute on function public.list_admins() to authenticated;
grant execute on function public.set_admin_role(uuid, text) to authenticated;
grant execute on function public.remove_admin(uuid) to authenticated;
grant execute on function public.set_admin_role_by_email(text, text) to authenticated;

revoke execute on function public.preview_drafts(text) from public;
grant execute on function public.preview_drafts(text) to anon, authenticated;

revoke execute on function public.upsert_vault_secret(text, text) from public, anon, authenticated;
grant execute on function public.upsert_vault_secret(text, text) to service_role;
