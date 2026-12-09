-- Phase 2: pages (typed sections) and the shared collections, all edited
-- through the publishing queue.
--
-- Same access model as before: public read (published rows for the
-- collections; every page row is a published page), no write grants for
-- anon/authenticated, and apply_publish() as the only writer.
--
-- Entity keys in publish_queue: the row id (uuid) for pages and every
-- collection. A caller may choose the id of a new row.

-- ── Tables ───────────────────────────────────────────────────────────────

create table public.pages (
  id          uuid primary key,
  path        text not null unique
                check (char_length(path) <= 200 and path ~ '^/$|^/[a-z0-9-]+(/[a-z0-9-]+)*$'),
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  seo         jsonb not null default '{"title": null, "description": null, "og_image_media_id": null, "noindex": false}'::jsonb
                check (jsonb_typeof(seo) = 'object'),
  sections    jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.testimonials (
  id               uuid primary key,
  quote            text not null check (char_length(btrim(quote)) between 1 and 1000),
  author           text not null check (char_length(btrim(author)) between 1 and 120),
  role             text check (char_length(role) <= 120),
  company          text check (char_length(company) <= 120),
  avatar_media_id  uuid references public.media (id) on delete restrict,
  rating           smallint check (rating between 1 and 5),
  sort             int not null default 0,
  published        boolean not null default true,
  updated_at       timestamptz not null default now()
);

create table public.faqs (
  id          uuid primary key,
  question    text not null check (char_length(btrim(question)) between 1 and 200),
  answer      text not null check (char_length(btrim(answer)) between 1 and 1500),
  sort        int not null default 0,
  published   boolean not null default true,
  updated_at  timestamptz not null default now()
);

create table public.clients (
  id             uuid primary key,
  name           text not null check (char_length(btrim(name)) between 1 and 120),
  logo_media_id  uuid not null references public.media (id) on delete restrict,
  url            text check (url is null or (char_length(url) <= 500 and url ~ '^https://[^[:space:]/?#]+[^[:space:]]*$')),
  sort           int not null default 0,
  published      boolean not null default true,
  updated_at     timestamptz not null default now()
);

create table public.stats (
  id          uuid primary key,
  value       text not null check (char_length(btrim(value)) between 1 and 12),
  label       text not null check (char_length(btrim(label)) between 1 and 60),
  sort        int not null default 0,
  published   boolean not null default true,
  updated_at  timestamptz not null default now()
);

create table public.team_members (
  id              uuid primary key,
  name            text not null check (char_length(btrim(name)) between 1 and 120),
  role            text not null check (char_length(btrim(role)) between 1 and 120),
  photo_media_id  uuid references public.media (id) on delete restrict,
  bio             text check (char_length(bio) <= 1000),
  linkedin        text check (linkedin is null or (char_length(linkedin) <= 500 and linkedin ~ '^https://[^[:space:]/?#]+[^[:space:]]*$')),
  sort            int not null default 0,
  published       boolean not null default true,
  updated_at      timestamptz not null default now()
);

create table public.authors (
  id               uuid primary key,
  slug             text not null unique check (char_length(slug) <= 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name             text not null check (char_length(btrim(name)) between 1 and 120),
  bio              text check (char_length(bio) <= 1000),
  avatar_media_id  uuid references public.media (id) on delete restrict,
  -- At most 10 https:// profile links (checked link by link in _validate_payload).
  same_as          text[] not null default '{}' check (cardinality(same_as) <= 10),
  published        boolean not null default true,
  updated_at       timestamptz not null default now()
);

create index testimonials_order_idx on public.testimonials (published, sort, id);
create index faqs_order_idx on public.faqs (published, sort, id);
create index clients_order_idx on public.clients (published, sort, id);
create index stats_order_idx on public.stats (published, sort, id);
create index team_members_order_idx on public.team_members (published, sort, id);

do $$
declare
  t text;
begin
  foreach t in array array['pages', 'testimonials', 'faqs', 'clients', 'stats', 'team_members', 'authors'] loop
    execute format('create trigger %1$s_touch before update on public.%1$I
                      for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
  foreach t in array array['testimonials', 'faqs', 'clients', 'stats', 'team_members', 'authors'] loop
    -- anon only ever sees published rows; signed-in admins also see unpublished ones.
    execute format('create policy "anon reads published" on public.%I for select to anon
                      using (published)', t);
    execute format('create policy "read published or admin" on public.%I for select to authenticated
                      using (published or (select public.is_admin()))', t);
  end loop;
end;
$$;

-- Every page row is live; unpublished pages exist only as drafts.
create policy "anyone reads pages" on public.pages for select to anon, authenticated using (true);

-- ── Queue: new entity types ──────────────────────────────────────────────

alter table public.publish_queue drop constraint publish_queue_entity_type_check;
alter table public.publish_queue add constraint publish_queue_entity_type_check check (entity_type in (
  'site_settings', 'global', 'redirect',
  'page', 'testimonial', 'faq', 'client', 'stat', 'team_member', 'author'));

-- ── Internal helpers ─────────────────────────────────────────────────────

create or replace function public._is_uuid(v text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select v is not null and v ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
$$;

-- Cache tag of a page path: '/' → page:home, '/a/b' → page:a:b.
create or replace function public._page_tag(p_path text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_path = '/' then 'page:home' else 'page:' || replace(substr(p_path, 2), '/', ':') end;
$$;

-- Raises P0422 unless `doc ->> key` is a string of 1..max characters (or,
-- when optional, absent / null / at most max characters).
create or replace function public._check_text(doc jsonb, key text, max int, required boolean, label text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  t text := jsonb_typeof(doc -> key);
begin
  if t is null or t = 'null' then
    if required then
      raise exception '% is required.', label using errcode = 'P0422';
    end if;
    return;
  end if;
  if t <> 'string' then
    raise exception '% must be text.', label using errcode = 'P0422';
  end if;
  if char_length(btrim(doc ->> key)) > max or (required and btrim(doc ->> key) = '') then
    raise exception '% must be 1 to % characters.', label, max using errcode = 'P0422';
  end if;
end;
$$;

-- An optional media id must exist in the library.
create or replace function public._check_media(doc jsonb, key text, required boolean, label text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if jsonb_typeof(doc -> key) is null or jsonb_typeof(doc -> key) = 'null' then
    if required then
      raise exception '% is required.', label using errcode = 'P0422';
    end if;
    return;
  end if;
  if not public._is_uuid(doc ->> key)
     or not exists (select 1 from public.media m where m.id = (doc ->> key)::uuid) then
    raise exception '% is not in the media library.', label using errcode = 'P0422';
  end if;
end;
$$;

-- Raises P0422 unless doc -> key is an array of n_min..n_max distinct uuids.
create or replace function public._check_ids(doc jsonb, key text, n_min int, n_max int, label text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  arr jsonb := doc -> key;
begin
  if jsonb_typeof(arr) is distinct from 'array'
     or jsonb_array_length(arr) not between n_min and n_max
     or exists (select 1 from jsonb_array_elements(arr) e
                 where jsonb_typeof(e) <> 'string' or not public._is_uuid(e #>> '{}'))
     or (select count(distinct e #>> '{}') from jsonb_array_elements(arr) e) <> jsonb_array_length(arr) then
    raise exception '% must list % to % distinct items.', label, n_min, n_max using errcode = 'P0422';
  end if;
end;
$$;

create or replace function public._check_count(doc jsonb, key text, n_min int, n_max int, label text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(doc -> key) is distinct from 'array'
     or jsonb_array_length(doc -> key) not between n_min and n_max then
    raise exception '% must have % to % entries.', label, n_min, n_max using errcode = 'P0422';
  end if;
end;
$$;

create or replace function public._is_rich_text(doc jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(doc) = 'object'
     and doc -> 'root' ->> 'type' = 'root'
     and jsonb_typeof(doc -> 'root' -> 'children') = 'array';
$$;

/**
 * Shape of a page's sections. The admin and the importer validate every
 * block fully with @ephoenix/content; this is the database's last line:
 * known types, unique ids, required keys, list sizes, media that exists.
 * Links anywhere in the payload are checked by first_unsafe_href().
 */
create or replace function public._validate_sections(p_sections jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  s     jsonb;
  d     jsonb;
  kind  text;
  n     int := 0;
begin
  if jsonb_typeof(p_sections) is distinct from 'array' then
    raise exception 'Sections must be a list.' using errcode = 'P0422';
  end if;
  if jsonb_array_length(p_sections) > 40 then
    raise exception 'A page holds at most 40 sections.' using errcode = 'P0422';
  end if;
  if (select count(distinct e ->> 'id') from jsonb_array_elements(p_sections) e) <> jsonb_array_length(p_sections) then
    raise exception 'Two sections share an id.' using errcode = 'P0422';
  end if;

  for s in select * from jsonb_array_elements(p_sections) loop
    n := n + 1;
    kind := s ->> 'type';
    d := s -> 'data';
    if jsonb_typeof(s) <> 'object' or not public._is_uuid(s ->> 'id') or jsonb_typeof(d) is distinct from 'object'
       or (s ? 'hidden' and jsonb_typeof(s -> 'hidden') <> 'boolean') then
      raise exception 'Section % needs an id, a type, hidden and data.', n using errcode = 'P0422';
    end if;

    case kind
      when 'hero' then
        perform public._check_text(d, 'headline', 120, true, format('Section %s headline', n));
        perform public._check_text(d, 'eyebrow', 60, false, format('Section %s eyebrow', n));
        perform public._check_text(d, 'subline', 300, false, format('Section %s subline', n));
        perform public._check_media(d, 'image', true, format('Section %s image', n));
        if d ->> 'highlight' is not null and position(d ->> 'highlight' in d ->> 'headline') = 0 then
          raise exception 'Section % highlight must be part of the headline.', n using errcode = 'P0422';
        end if;
        if jsonb_typeof(d -> 'messages') = 'array' and (
             jsonb_array_length(d -> 'messages') > 3
             or exists (select 1 from jsonb_array_elements_text(d -> 'messages') m where char_length(m) > 48)) then
          raise exception 'Section % has at most 3 messages of 48 characters.', n using errcode = 'P0422';
        end if;
        if jsonb_typeof(d -> 'proof') = 'array' and jsonb_array_length(d -> 'proof') > 6 then
          raise exception 'Section % has at most 6 proof points.', n using errcode = 'P0422';
        end if;
      when 'logo_wall' then perform public._check_ids(d, 'clientIds', 0, 50, format('Section %s clients', n));
      when 'stats' then perform public._check_ids(d, 'statIds', 0, 50, format('Section %s stats', n));
      when 'testimonials' then perform public._check_ids(d, 'testimonialIds', 0, 50, format('Section %s testimonials', n));
      when 'faq' then perform public._check_ids(d, 'faqIds', 1, 20, format('Section %s questions', n));
      when 'team' then
        perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
        perform public._check_ids(d, 'memberIds', 0, 50, format('Section %s team members', n));
      when 'highlights' then
        perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
        perform public._check_count(d, 'items', 0, 12, format('Section %s rows', n));
      when 'cards' then
        perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
        perform public._check_count(d, 'items', 1, 12, format('Section %s cards', n));
        if coalesce(d ->> 'columns', '') not in ('2', '3', '4')
           or coalesce(d ->> 'variant', '') not in ('problem', 'capability', 'persona', 'value', 'feature') then
          raise exception 'Section % needs a card style and 2, 3 or 4 columns.', n using errcode = 'P0422';
        end if;
      when 'process' then
        perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
        perform public._check_count(d, 'steps', 2, 8, format('Section %s steps', n));
      when 'text_media' then
        perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
        perform public._check_media(d, 'image', false, format('Section %s image', n));
        if not public._is_rich_text(d -> 'body') then
          raise exception 'Section % text is not rich text.', n using errcode = 'P0422';
        end if;
      when 'quote' then
        perform public._check_text(d, 'quote', 400, true, format('Section %s quote', n));
        perform public._check_text(d, 'attribution', 120, false, format('Section %s attribution', n));
      when 'cta_banner' then
        perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
        if jsonb_typeof(d -> 'cta') is distinct from 'object' or d -> 'cta' ->> 'href' is null then
          raise exception 'Section % needs a button.', n using errcode = 'P0422';
        end if;
      when 'rich_text' then
        if not public._is_rich_text(d -> 'body') then
          raise exception 'Section % text is not rich text.', n using errcode = 'P0422';
        end if;
      when 'lead_form' then
        perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
        perform public._check_text(d, 'submitLabel', 40, true, format('Section %s button label', n));
        perform public._check_text(d, 'successMessage', 300, true, format('Section %s success message', n));
      else
        raise exception 'Section % has an unknown type "%".', n, coalesce(kind, '') using errcode = 'P0422';
    end case;
  end loop;
end;
$$;

-- Phase 1's validator keeps handling site_settings, global and redirect.
alter function public._validate_payload(text, text, text, jsonb) rename to _validate_payload_core;

create or replace function public._validate_payload(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  bad text;
begin
  if p_type in ('site_settings', 'global', 'redirect') then
    perform public._validate_payload_core(p_type, p_key, p_action, p_payload);
    return;
  end if;
  if p_type not in ('page', 'testimonial', 'faq', 'client', 'stat', 'team_member', 'author') then
    raise exception 'Unknown entity type "%".', p_type using errcode = 'P0422';
  end if;
  if not public._is_uuid(p_key) then
    raise exception 'The entity key must be the row id (a uuid).' using errcode = 'P0422';
  end if;
  if p_payload ? 'id' and p_payload ->> 'id' <> p_key then
    raise exception 'The payload id does not match the entity key.' using errcode = 'P0422';
  end if;
  if p_action = 'delete' then
    return;
  end if;

  bad := public.first_unsafe_href(p_payload);
  if bad is not null then
    raise exception 'Links must be a site path such as /contact or an https:// URL (check "%").', bad
      using errcode = 'P0422';
  end if;
  if p_payload ? 'sort' and jsonb_typeof(p_payload -> 'sort') <> 'number' then
    raise exception 'Order must be a number.' using errcode = 'P0422';
  end if;
  if p_payload ? 'published' and jsonb_typeof(p_payload -> 'published') <> 'boolean' then
    raise exception 'Published must be true or false.' using errcode = 'P0422';
  end if;

  case p_type
    when 'page' then
      if coalesce(p_payload ->> 'path', '') !~ '^/$|^/[a-z0-9-]+(/[a-z0-9-]+)*$' or char_length(p_payload ->> 'path') > 200 then
        raise exception 'The path must be / or lower-case words joined by - and /.' using errcode = 'P0422';
      end if;
      perform public._check_text(p_payload, 'title', 120, true, 'Title');
      if jsonb_typeof(p_payload -> 'seo') is distinct from 'object' then
        raise exception 'The page needs its SEO settings.' using errcode = 'P0422';
      end if;
      perform public._check_text(p_payload -> 'seo', 'title', 70, false, 'Search title');
      perform public._check_text(p_payload -> 'seo', 'description', 300, false, 'Search description');
      perform public._check_media(p_payload -> 'seo', 'og_image_media_id', false, 'Share image');
      perform public._validate_sections(p_payload -> 'sections');
      if exists (select 1 from public.pages pg where pg.path = p_payload ->> 'path' and pg.id <> p_key::uuid) then
        raise exception 'Another page already uses %.', p_payload ->> 'path' using errcode = 'P0409';
      end if;
    when 'testimonial' then
      perform public._check_text(p_payload, 'quote', 1000, true, 'Quote');
      perform public._check_text(p_payload, 'author', 120, true, 'Author');
      perform public._check_text(p_payload, 'role', 120, false, 'Role');
      perform public._check_text(p_payload, 'company', 120, false, 'Company');
      perform public._check_media(p_payload, 'avatar_media_id', false, 'Photo');
      if jsonb_typeof(p_payload -> 'rating') = 'number' and (p_payload ->> 'rating')::numeric not in (1, 2, 3, 4, 5) then
        raise exception 'Rating is 1 to 5.' using errcode = 'P0422';
      end if;
    when 'faq' then
      perform public._check_text(p_payload, 'question', 200, true, 'Question');
      perform public._check_text(p_payload, 'answer', 1500, true, 'Answer');
    when 'client' then
      perform public._check_text(p_payload, 'name', 120, true, 'Name');
      perform public._check_media(p_payload, 'logo_media_id', true, 'Logo');
      if p_payload ->> 'url' is not null and (p_payload ->> 'url') !~ '^https://[^[:space:]/?#]+[^[:space:]]*$' then
        raise exception 'The client website must be an https:// link.' using errcode = 'P0422';
      end if;
    when 'stat' then
      perform public._check_text(p_payload, 'value', 12, true, 'Value');
      perform public._check_text(p_payload, 'label', 60, true, 'Label');
    when 'team_member' then
      perform public._check_text(p_payload, 'name', 120, true, 'Name');
      perform public._check_text(p_payload, 'role', 120, true, 'Role');
      perform public._check_text(p_payload, 'bio', 1000, false, 'Bio');
      perform public._check_media(p_payload, 'photo_media_id', false, 'Photo');
      if p_payload ->> 'linkedin' is not null and (p_payload ->> 'linkedin') !~ '^https://[^[:space:]/?#]+[^[:space:]]*$' then
        raise exception 'LinkedIn must be an https:// link.' using errcode = 'P0422';
      end if;
    when 'author' then
      if coalesce(p_payload ->> 'slug', '') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_payload ->> 'slug') > 80 then
        raise exception 'The slug must be lower-case words joined by -.' using errcode = 'P0422';
      end if;
      perform public._check_text(p_payload, 'name', 120, true, 'Name');
      perform public._check_text(p_payload, 'bio', 1000, false, 'Bio');
      perform public._check_media(p_payload, 'avatar_media_id', false, 'Photo');
      if p_payload ? 'same_as' and (
           jsonb_typeof(p_payload -> 'same_as') <> 'array'
           or jsonb_array_length(p_payload -> 'same_as') > 10
           or exists (select 1 from jsonb_array_elements(p_payload -> 'same_as') e
                       where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^https://[^[:space:]/?#]+[^[:space:]]*$')) then
        raise exception 'Profile links must be at most 10 https:// links.' using errcode = 'P0422';
      end if;
      if exists (select 1 from public.authors a where a.slug = p_payload ->> 'slug' and a.id <> p_key::uuid) then
        raise exception 'Another author already uses the slug %.', p_payload ->> 'slug' using errcode = 'P0409';
      end if;
  end case;
end;
$$;

-- ── Applying one queue item ──────────────────────────────────────────────

/** Writes one queue item to its live table; returns the cache tags to drop. */
create or replace function public._apply_entity(q public.publish_queue)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  p        jsonb := q.payload;
  rid      uuid;
  old_path text;
  tags     text[];
begin
  case q.entity_type
    when 'site_settings' then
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
      return array['site-settings'];

    when 'global' then
      insert into public.globals (key, data) values (q.entity_key, p)
      on conflict (key) do update set data = excluded.data;
      return array['global:' || q.entity_key];

    when 'redirect' then
      if q.action = 'delete' then
        delete from public.redirects where source_path = q.entity_key;
      else
        insert into public.redirects (source_path, target_path, status)
        values (q.entity_key, p ->> 'target_path', coalesce((p ->> 'status')::smallint, 301))
        on conflict (source_path) do update
          set target_path = excluded.target_path, status = excluded.status;
      end if;
      return array['redirects'];

    when 'page' then
      rid := q.entity_key::uuid;
      select path into old_path from public.pages where id = rid;
      if q.action = 'delete' then
        delete from public.pages where id = rid;
        return case when old_path is null then array['pages'] else array['pages', public._page_tag(old_path)] end;
      end if;
      tags := array['pages', public._page_tag(p ->> 'path')];
      -- A page now lives where a redirect used to send people: the page wins.
      if exists (select 1 from public.redirects where source_path = p ->> 'path') then
        delete from public.redirects where source_path = p ->> 'path';
        tags := array_append(tags, 'redirects');
      end if;
      insert into public.pages (id, path, title, seo, sections)
      values (rid, p ->> 'path', btrim(p ->> 'title'), p -> 'seo', coalesce(p -> 'sections', '[]'::jsonb))
      on conflict (id) do update
        set path = excluded.path, title = excluded.title, seo = excluded.seo, sections = excluded.sections;
      if old_path is not null and old_path <> p ->> 'path' then
        tags := tags || public._page_tag(old_path);
        -- The old URL keeps working (a chain-free 301; record_redirect also
        -- revalidates 'redirects'). The home page path has no redirect.
        if old_path <> '/' then
          perform public.record_redirect(old_path, p ->> 'path');
        end if;
      end if;
      return tags;

    when 'testimonial' then
      rid := q.entity_key::uuid;
      if q.action = 'delete' then
        delete from public.testimonials where id = rid;
      else
        insert into public.testimonials (id, quote, author, role, company, avatar_media_id, rating, sort, published)
        values (rid, btrim(p ->> 'quote'), btrim(p ->> 'author'), nullif(btrim(p ->> 'role'), ''),
                nullif(btrim(p ->> 'company'), ''), nullif(p ->> 'avatar_media_id', '')::uuid,
                (p ->> 'rating')::smallint, coalesce((p ->> 'sort')::int, 0), coalesce((p ->> 'published')::boolean, true))
        on conflict (id) do update
          set quote = excluded.quote, author = excluded.author, role = excluded.role, company = excluded.company,
              avatar_media_id = excluded.avatar_media_id, rating = excluded.rating, sort = excluded.sort,
              published = excluded.published;
      end if;
      return array['testimonials'];

    when 'faq' then
      rid := q.entity_key::uuid;
      if q.action = 'delete' then
        delete from public.faqs where id = rid;
      else
        insert into public.faqs (id, question, answer, sort, published)
        values (rid, btrim(p ->> 'question'), btrim(p ->> 'answer'), coalesce((p ->> 'sort')::int, 0),
                coalesce((p ->> 'published')::boolean, true))
        on conflict (id) do update
          set question = excluded.question, answer = excluded.answer, sort = excluded.sort, published = excluded.published;
      end if;
      return array['faqs'];

    when 'client' then
      rid := q.entity_key::uuid;
      if q.action = 'delete' then
        delete from public.clients where id = rid;
      else
        insert into public.clients (id, name, logo_media_id, url, sort, published)
        values (rid, btrim(p ->> 'name'), (p ->> 'logo_media_id')::uuid, nullif(btrim(p ->> 'url'), ''),
                coalesce((p ->> 'sort')::int, 0), coalesce((p ->> 'published')::boolean, true))
        on conflict (id) do update
          set name = excluded.name, logo_media_id = excluded.logo_media_id, url = excluded.url,
              sort = excluded.sort, published = excluded.published;
      end if;
      return array['clients'];

    when 'stat' then
      rid := q.entity_key::uuid;
      if q.action = 'delete' then
        delete from public.stats where id = rid;
      else
        insert into public.stats (id, value, label, sort, published)
        values (rid, btrim(p ->> 'value'), btrim(p ->> 'label'), coalesce((p ->> 'sort')::int, 0),
                coalesce((p ->> 'published')::boolean, true))
        on conflict (id) do update
          set value = excluded.value, label = excluded.label, sort = excluded.sort, published = excluded.published;
      end if;
      return array['stats'];

    when 'team_member' then
      rid := q.entity_key::uuid;
      if q.action = 'delete' then
        delete from public.team_members where id = rid;
      else
        insert into public.team_members (id, name, role, photo_media_id, bio, linkedin, sort, published)
        values (rid, btrim(p ->> 'name'), btrim(p ->> 'role'), nullif(p ->> 'photo_media_id', '')::uuid,
                nullif(btrim(p ->> 'bio'), ''), nullif(btrim(p ->> 'linkedin'), ''),
                coalesce((p ->> 'sort')::int, 0), coalesce((p ->> 'published')::boolean, true))
        on conflict (id) do update
          set name = excluded.name, role = excluded.role, photo_media_id = excluded.photo_media_id, bio = excluded.bio,
              linkedin = excluded.linkedin, sort = excluded.sort, published = excluded.published;
      end if;
      return array['team'];

    when 'author' then
      rid := q.entity_key::uuid;
      if q.action = 'delete' then
        delete from public.authors where id = rid;
      else
        insert into public.authors (id, slug, name, bio, avatar_media_id, same_as, published)
        values (rid, p ->> 'slug', btrim(p ->> 'name'), nullif(btrim(p ->> 'bio'), ''),
                nullif(p ->> 'avatar_media_id', '')::uuid,
                coalesce((select array_agg(e) from jsonb_array_elements_text(p -> 'same_as') e), '{}'),
                coalesce((p ->> 'published')::boolean, true))
        on conflict (id) do update
          set slug = excluded.slug, name = excluded.name, bio = excluded.bio, avatar_media_id = excluded.avatar_media_id,
              same_as = excluded.same_as, published = excluded.published;
      end if;
      return array['authors'];
  end case;
  return array[]::text[];
end;
$$;

revoke execute on function public._apply_entity(public.publish_queue) from public, anon, authenticated;

-- Same contract as Phase 1, with every entity type: validate, write, record
-- a revision, close the item, drop its schedule and tokens, revalidate.
create or replace function public._apply_publish(p_queue_id uuid, p_via text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q     public.publish_queue;
  tags  text[];
begin
  select * into q from public.publish_queue where id = p_queue_id for update;
  if not found then
    raise exception 'Nothing to publish: the draft no longer exists.' using errcode = 'P0404';
  end if;
  if q.status not in ('draft', 'scheduled') then
    raise exception 'This change is already %.', q.status using errcode = 'P0409';
  end if;

  perform public._validate_payload(q.entity_type, q.entity_key, q.action, q.payload);
  tags := public._apply_entity(q);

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

  perform public._revalidate(tags);
end;
$$;

revoke execute on function public._apply_publish(uuid, text) from public, anon, authenticated;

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
    when 'page' then array['pages']
    when 'testimonial' then array['testimonials']
    when 'faq' then array['faqs']
    when 'client' then array['clients']
    when 'stat' then array['stats']
    when 'team_member' then array['team']
    when 'author' then array['authors']
    else array[]::text[]
  end;
$$;

-- ── Media usage covers pages and collections ─────────────────────────────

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
    select 'page', pg.id::text, 'Page: ' || pg.path
      from public.pages pg
     where position(needle in pg.sections::text) > 0 or position(needle in pg.seo::text) > 0
    union all
    select 'testimonial', t.id::text, 'Testimonial: ' || t.author from public.testimonials t where t.avatar_media_id = p_media_id
    union all
    select 'client', c.id::text, 'Client: ' || c.name from public.clients c where c.logo_media_id = p_media_id
    union all
    select 'team_member', m.id::text, 'Team: ' || m.name from public.team_members m where m.photo_media_id = p_media_id
    union all
    select 'author', a.id::text, 'Author: ' || a.name from public.authors a where a.avatar_media_id = p_media_id
    union all
    select q.entity_type, q.entity_key, coalesce('Draft: ' || q.label, 'Draft: ' || q.entity_type)
      from public.publish_queue q
     where q.status in ('draft', 'scheduled') and position(needle in q.payload::text) > 0;
end;
$$;

revoke execute on function public.media_usage(uuid) from public, anon;
grant execute on function public.media_usage(uuid) to authenticated;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._is_uuid(text)', 'public._page_tag(text)', 'public._check_text(jsonb, text, int, boolean, text)',
    'public._check_media(jsonb, text, boolean, text)', 'public._check_ids(jsonb, text, int, int, text)',
    'public._check_count(jsonb, text, int, int, text)', 'public._is_rich_text(jsonb)',
    'public._validate_sections(jsonb)', 'public._validate_payload(text, text, text, jsonb)',
    'public._validate_payload_core(text, text, text, jsonb)', 'public._tags_for(text, text)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
