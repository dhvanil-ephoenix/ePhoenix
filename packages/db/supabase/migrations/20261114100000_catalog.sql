-- Catalogue: service categories, services, industries, case studies, blog posts and tags.
--
-- Everything is published through the same queue as pages and collections. This migration
-- extends the queue by putting dispatchers in front of the existing functions (renamed to
-- *_base) instead of copying them:
--   _validate_payload, _apply_entity, _tags_for, _validate_sections, media_usage.
-- anon only ever reads published rows; signed-in admins also see unpublished ones.

-- ── Tables ───────────────────────────────────────────────────────────────

create table public.service_categories (
  id           uuid primary key,
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  description  text check (char_length(description) <= 400),
  sort         int not null default 0,
  published    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.industries (
  id          uuid primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  summary     text not null check (char_length(btrim(summary)) between 1 and 300),
  seo         jsonb not null default '{"title": null, "description": null, "og_image_media_id": null, "noindex": false}'::jsonb
                check (jsonb_typeof(seo) = 'object'),
  sections    jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  sort        int not null default 0,
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.services (
  id            uuid primary key,
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  category_id   uuid not null references public.service_categories (id) on delete restrict,
  title         text not null check (char_length(btrim(title)) between 1 and 120),
  summary       text not null check (char_length(btrim(summary)) between 1 and 300),
  seo           jsonb not null default '{"title": null, "description": null, "og_image_media_id": null, "noindex": false}'::jsonb
                  check (jsonb_typeof(seo) = 'object'),
  sections      jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  industry_ids  uuid[] not null default '{}',
  sort          int not null default 0,
  published     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.case_studies (
  id              uuid primary key,
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  title           text not null check (char_length(btrim(title)) between 1 and 160),
  client_name     text check (char_length(client_name) <= 120),
  summary         text not null check (char_length(btrim(summary)) between 1 and 300),
  cover_media_id  uuid references public.media (id) on delete restrict,
  facts           jsonb not null default '{"duration": null, "industry": null, "services": null, "technologies": []}'::jsonb
                    check (jsonb_typeof(facts) = 'object'),
  sections        jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  service_ids     uuid[] not null default '{}',
  industry_ids    uuid[] not null default '{}',
  published_at    timestamptz not null default now(),
  seo             jsonb not null default '{"title": null, "description": null, "og_image_media_id": null, "noindex": false}'::jsonb
                    check (jsonb_typeof(seo) = 'object'),
  published       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.tags (
  id          uuid primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.posts (
  id               uuid primary key,
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  title            text not null check (char_length(btrim(title)) between 1 and 160),
  excerpt          text not null check (char_length(btrim(excerpt)) between 1 and 300),
  cover_media_id   uuid references public.media (id) on delete restrict,
  author_id        uuid references public.authors (id) on delete set null,
  body             jsonb not null check (jsonb_typeof(body) = 'object'),
  tag_ids          uuid[] not null default '{}',
  service_ids      uuid[] not null default '{}',
  industry_ids     uuid[] not null default '{}',
  published_at     timestamptz not null default now(),
  reading_minutes  int not null default 1 check (reading_minutes between 1 and 600),
  seo              jsonb not null default '{"title": null, "description": null, "og_image_media_id": null, "noindex": false}'::jsonb
                     check (jsonb_typeof(seo) = 'object'),
  published        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index service_categories_order_idx on public.service_categories (published, sort, id);
create index services_order_idx on public.services (published, category_id, sort, id);
create index services_industries_idx on public.services using gin (industry_ids);
create index industries_order_idx on public.industries (published, sort, id);
create index case_studies_order_idx on public.case_studies (published, published_at desc, id);
create index case_studies_services_idx on public.case_studies using gin (service_ids);
create index case_studies_industries_idx on public.case_studies using gin (industry_ids);
create index posts_order_idx on public.posts (published, published_at desc, id);
create index posts_tags_idx on public.posts using gin (tag_ids);
create index posts_services_idx on public.posts using gin (service_ids);
create index posts_industries_idx on public.posts using gin (industry_ids);

do $$
declare
  t text;
begin
  foreach t in array array['service_categories', 'services', 'industries', 'case_studies', 'tags', 'posts'] loop
    execute format('create trigger %1$s_touch before update on public.%1$I
                      for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy "anon reads published" on public.%I for select to anon using (published)', t);
    execute format('create policy "read published or admin" on public.%I for select to authenticated
                      using (published or (select public.is_admin()))', t);
  end loop;
end;
$$;

-- ── Queue: new entity types ──────────────────────────────────────────────

alter table public.publish_queue drop constraint publish_queue_entity_type_check;
alter table public.publish_queue add constraint publish_queue_entity_type_check check (entity_type in (
  'site_settings', 'global', 'redirect',
  'page', 'testimonial', 'faq', 'client', 'stat', 'team_member', 'author',
  'service_category', 'service', 'industry', 'case_study', 'post', 'tag'));

-- ── Sections: two new block types ────────────────────────────────────────

alter function public._validate_sections(jsonb) rename to _validate_sections_base;

create or replace function public._validate_sections(p_sections jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  s     jsonb;
  d     jsonb;
  n     int := 0;
  rest  jsonb := '[]'::jsonb;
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
    d := s -> 'data';
    case s ->> 'type'
      when 'collection_grid' then
        if not public._is_uuid(s ->> 'id') or jsonb_typeof(d) is distinct from 'object' then
          raise exception 'Section % needs an id and data.', n using errcode = 'P0422';
        end if;
        perform public._check_text(d, 'heading', 120, false, format('Section %s heading', n));
        perform public._check_text(d, 'intro', 400, false, format('Section %s intro', n));
        if coalesce(d ->> 'collection', '') not in ('services', 'industries', 'case_studies', 'posts')
           or jsonb_typeof(d -> 'groupByCategory') is distinct from 'boolean'
           or (jsonb_typeof(d -> 'limit') = 'number' and ((d ->> 'limit')::numeric not between 1 and 24
                                                          or (d ->> 'limit')::numeric <> trunc((d ->> 'limit')::numeric)))
           or (d ? 'limit' and jsonb_typeof(d -> 'limit') not in ('number', 'null')) then
          raise exception 'Section % needs a list type, a grouping flag and a limit of 1 to 24.', n using errcode = 'P0422';
        end if;
      when 'case_studies' then
        if not public._is_uuid(s ->> 'id') or jsonb_typeof(d) is distinct from 'object' then
          raise exception 'Section % needs an id and data.', n using errcode = 'P0422';
        end if;
        perform public._check_text(d, 'heading', 120, false, format('Section %s heading', n));
        perform public._check_text(d, 'intro', 400, false, format('Section %s intro', n));
        perform public._check_ids(d, 'caseStudyIds', 0, 12, format('Section %s case studies', n));
        if jsonb_typeof(d -> 'limit') is distinct from 'number'
           or (d ->> 'limit')::numeric not between 1 and 12 then
          raise exception 'Section % shows 1 to 12 case studies.', n using errcode = 'P0422';
        end if;
      else
        rest := rest || jsonb_build_array(s);
    end case;
  end loop;
  perform public._validate_sections_base(rest);
end;
$$;

-- ── Validation ───────────────────────────────────────────────────────────

-- _is_rich_text returned NULL (not false) for an object without `root`, so `if not ...` let it
-- through. Redefined to always return true or false; every caller benefits.
create or replace function public._is_rich_text(doc jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(doc) = 'object'
      and doc -> 'root' ->> 'type' = 'root'
      and jsonb_typeof(doc -> 'root' -> 'children') = 'array',
    false);
$$;

create or replace function public._check_slug(doc jsonb, max int, label text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if coalesce(doc ->> 'slug', '') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(doc ->> 'slug') > max then
    raise exception '% must be lower-case words joined by hyphens (at most % characters).', label, max
      using errcode = 'P0422';
  end if;
end;
$$;

create or replace function public._check_seo(doc jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if doc ? 'seo' and jsonb_typeof(doc -> 'seo') not in ('object', 'null') then
    raise exception 'Search settings must be an object.' using errcode = 'P0422';
  end if;
  if jsonb_typeof(doc -> 'seo') = 'object' then
    perform public._check_text(doc -> 'seo', 'title', 70, false, 'Search title');
    perform public._check_text(doc -> 'seo', 'description', 300, false, 'Search description');
    perform public._check_media(doc -> 'seo', 'og_image_media_id', false, 'Share image');
    if (doc -> 'seo') ? 'noindex' and jsonb_typeof(doc -> 'seo' -> 'noindex') <> 'boolean' then
      raise exception 'noindex must be true or false.' using errcode = 'P0422';
    end if;
  end if;
end;
$$;

/** Fails when another row of `p_table` already uses this slug. */
create or replace function public._check_slug_free(p_table text, p_slug text, p_id uuid, p_label text)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  taken boolean;
begin
  execute format('select exists (select 1 from public.%I where slug = $1 and id <> $2)', p_table)
    into taken using p_slug, p_id;
  if taken then
    raise exception 'Another % already uses the slug %.', p_label, p_slug using errcode = 'P0409';
  end if;
end;
$$;

create or replace function public._validate_catalog(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  p    jsonb := p_payload;
  f    jsonb;
  bad  text;
begin
  if not public._is_uuid(p_key) then
    raise exception 'The entity key must be the row id (a uuid).' using errcode = 'P0422';
  end if;
  if p ? 'id' and p ->> 'id' <> p_key then
    raise exception 'The payload id does not match the entity key.' using errcode = 'P0422';
  end if;
  if p_action = 'delete' then
    return;
  end if;
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'The content must be an object.' using errcode = 'P0422';
  end if;
  bad := public.first_unsafe_href(p);
  if bad is not null then
    raise exception 'Unsafe link "%". Use a /path on this site or an https:// address.', left(bad, 80)
      using errcode = 'P0422';
  end if;

  case p_type
    when 'service_category' then
      perform public._check_slug(p, 100, 'The slug');
      perform public._check_slug_free('service_categories', p ->> 'slug', p_key::uuid, 'category');
      perform public._check_text(p, 'name', 120, true, 'Name');
      perform public._check_text(p, 'description', 400, false, 'Description');
    when 'tag' then
      perform public._check_slug(p, 60, 'The slug');
      perform public._check_slug_free('tags', p ->> 'slug', p_key::uuid, 'tag');
      perform public._check_text(p, 'name', 60, true, 'Name');
    when 'service' then
      perform public._check_slug(p, 100, 'The slug');
      perform public._check_slug_free('services', p ->> 'slug', p_key::uuid, 'service');
      perform public._check_text(p, 'title', 120, true, 'Title');
      perform public._check_text(p, 'summary', 300, true, 'Summary');
      if not public._is_uuid(p ->> 'category_id')
         or not exists (select 1 from public.service_categories c where c.id = (p ->> 'category_id')::uuid) then
        raise exception 'Choose an existing category.' using errcode = 'P0422';
      end if;
      if p ? 'industry_ids' and jsonb_typeof(p -> 'industry_ids') <> 'null' then perform public._check_ids(p, 'industry_ids', 0, 20, 'Industries'); end if;
      perform public._check_seo(p);
      perform public._validate_sections(coalesce(p -> 'sections', '[]'::jsonb));
    when 'industry' then
      perform public._check_slug(p, 100, 'The slug');
      perform public._check_slug_free('industries', p ->> 'slug', p_key::uuid, 'industry');
      perform public._check_text(p, 'name', 120, true, 'Name');
      perform public._check_text(p, 'summary', 300, true, 'Summary');
      perform public._check_seo(p);
      perform public._validate_sections(coalesce(p -> 'sections', '[]'::jsonb));
    when 'case_study' then
      perform public._check_slug(p, 100, 'The slug');
      perform public._check_slug_free('case_studies', p ->> 'slug', p_key::uuid, 'case study');
      perform public._check_text(p, 'title', 160, true, 'Title');
      perform public._check_text(p, 'client_name', 120, false, 'Client');
      perform public._check_text(p, 'summary', 300, true, 'Summary');
      perform public._check_media(p, 'cover_media_id', false, 'Cover image');
      if p ? 'service_ids' and jsonb_typeof(p -> 'service_ids') <> 'null' then perform public._check_ids(p, 'service_ids', 0, 20, 'Services'); end if;
      if p ? 'industry_ids' and jsonb_typeof(p -> 'industry_ids') <> 'null' then perform public._check_ids(p, 'industry_ids', 0, 20, 'Industries'); end if;
      f := coalesce(p -> 'facts', '{}'::jsonb);
      if jsonb_typeof(f) <> 'object' then
        raise exception 'Facts must be an object.' using errcode = 'P0422';
      end if;
      perform public._check_text(f, 'duration', 80, false, 'Duration');
      perform public._check_text(f, 'industry', 120, false, 'Industry');
      perform public._check_text(f, 'services', 200, false, 'Services');
      if f ? 'technologies' and (jsonb_typeof(f -> 'technologies') <> 'array'
         or jsonb_array_length(f -> 'technologies') > 30
         or exists (select 1 from jsonb_array_elements(f -> 'technologies') e
                    where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') not between 1 and 60)) then
        raise exception 'Technologies are up to 30 names of 60 characters.' using errcode = 'P0422';
      end if;
      perform public._check_seo(p);
      perform public._validate_sections(coalesce(p -> 'sections', '[]'::jsonb));
    when 'post' then
      perform public._check_slug(p, 120, 'The slug');
      perform public._check_slug_free('posts', p ->> 'slug', p_key::uuid, 'post');
      perform public._check_text(p, 'title', 160, true, 'Title');
      perform public._check_text(p, 'excerpt', 300, true, 'Excerpt');
      perform public._check_media(p, 'cover_media_id', false, 'Cover image');
      if nullif(p ->> 'author_id', '') is not null and (not public._is_uuid(p ->> 'author_id')
         or not exists (select 1 from public.authors a where a.id = (p ->> 'author_id')::uuid)) then
        raise exception 'Choose an existing author.' using errcode = 'P0422';
      end if;
      if not public._is_rich_text(p -> 'body') then
        raise exception 'The article body is not valid rich text.' using errcode = 'P0422';
      end if;
      if p ? 'tag_ids' and jsonb_typeof(p -> 'tag_ids') <> 'null' then perform public._check_ids(p, 'tag_ids', 0, 20, 'Tags'); end if;
      if p ? 'service_ids' and jsonb_typeof(p -> 'service_ids') <> 'null' then perform public._check_ids(p, 'service_ids', 0, 20, 'Services'); end if;
      if p ? 'industry_ids' and jsonb_typeof(p -> 'industry_ids') <> 'null' then perform public._check_ids(p, 'industry_ids', 0, 20, 'Industries'); end if;
      if p ? 'published_at' and jsonb_typeof(p -> 'published_at') <> 'null'
         and (p ->> 'published_at') !~ '^\d{4}-\d{2}-\d{2}' then
        raise exception 'The publish date must be an ISO date.' using errcode = 'P0422';
      end if;
      perform public._check_seo(p);
    else
      raise exception 'Unknown entity type "%".', p_type using errcode = 'P0422';
  end case;
end;
$$;

alter function public._validate_payload(text, text, text, jsonb) rename to _validate_payload_base;

create or replace function public._validate_payload(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_type in ('service_category', 'service', 'industry', 'case_study', 'post', 'tag') then
    perform public._validate_catalog(p_type, p_key, p_action, p_payload);
  else
    perform public._validate_payload_base(p_type, p_key, p_action, p_payload);
  end if;
end;
$$;

-- ── Applying ─────────────────────────────────────────────────────────────

/** Words in a rich-text document → minutes at 220 words a minute (at least 1). */
create or replace function public._reading_minutes(p_body jsonb)
returns int
language sql
immutable
set search_path = ''
as $$
  select greatest(1, ceil(coalesce(sum(array_length(regexp_split_to_array(btrim(t #>> '{}'), '\s+'), 1)), 0) / 220.0)::int)
    from jsonb_path_query(coalesce(p_body, '{}'::jsonb), 'strict $.**.text') t
   where btrim(t #>> '{}') <> '';
$$;

create or replace function public._uuid_array(p jsonb, key text)
returns uuid[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(e::uuid), '{}') from jsonb_array_elements_text(coalesce(p -> key, '[]'::jsonb)) e;
$$;

create or replace function public._seo_of(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'title', nullif(btrim(p -> 'seo' ->> 'title'), ''),
    'description', nullif(btrim(p -> 'seo' ->> 'description'), ''),
    'og_image_media_id', nullif(p -> 'seo' ->> 'og_image_media_id', ''),
    'noindex', coalesce((p -> 'seo' ->> 'noindex')::boolean, false));
$$;

create or replace function public._apply_catalog(q public.publish_queue)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  p         jsonb := q.payload;
  rid       uuid := q.entity_key::uuid;
  old_slug  text;
  prefix    text;
  tbl       text;
  tag_kind  text;
  tags      text[];
begin
  case q.entity_type
    when 'service_category' then tbl := 'service_categories'; prefix := null;              tags := array['service-categories', 'services'];
    when 'service'          then tbl := 'services';           prefix := '/services/';      tag_kind := 'service';
                                 tags := array['services'];
    when 'industry'         then tbl := 'industries';         prefix := '/industries/';    tag_kind := 'industry';
                                 tags := array['industries'];
    when 'case_study'       then tbl := 'case_studies';       prefix := '/case-studies/';  tag_kind := 'case-study';
                                 tags := array['case-studies'];
    when 'post'             then tbl := 'posts';              prefix := '/blog/';          tag_kind := 'post';
                                 tags := array['posts'];
    when 'tag'              then tbl := 'tags';               prefix := null;              tags := array['tags', 'posts'];
  end case;

  execute format('select slug from public.%I where id = $1', tbl) into old_slug using rid;

  if q.action = 'delete' then
    execute format('delete from public.%I where id = $1', tbl) using rid;
    if tag_kind is not null and old_slug is not null then
      tags := tags || (tag_kind || ':' || old_slug);
    end if;
    return tags;
  end if;

  case q.entity_type
    when 'service_category' then
      insert into public.service_categories (id, slug, name, description, sort, published)
      values (rid, p ->> 'slug', btrim(p ->> 'name'), nullif(btrim(p ->> 'description'), ''),
              coalesce((p ->> 'sort')::int, 0), coalesce((p ->> 'published')::boolean, true))
      on conflict (id) do update
        set slug = excluded.slug, name = excluded.name, description = excluded.description,
            sort = excluded.sort, published = excluded.published;
    when 'tag' then
      insert into public.tags (id, slug, name, published)
      values (rid, p ->> 'slug', btrim(p ->> 'name'), coalesce((p ->> 'published')::boolean, true))
      on conflict (id) do update set slug = excluded.slug, name = excluded.name, published = excluded.published;
    when 'service' then
      insert into public.services (id, slug, category_id, title, summary, seo, sections, industry_ids, sort, published)
      values (rid, p ->> 'slug', (p ->> 'category_id')::uuid, btrim(p ->> 'title'), btrim(p ->> 'summary'),
              public._seo_of(p), coalesce(p -> 'sections', '[]'::jsonb), public._uuid_array(p, 'industry_ids'),
              coalesce((p ->> 'sort')::int, 0), coalesce((p ->> 'published')::boolean, true))
      on conflict (id) do update
        set slug = excluded.slug, category_id = excluded.category_id, title = excluded.title,
            summary = excluded.summary, seo = excluded.seo, sections = excluded.sections,
            industry_ids = excluded.industry_ids, sort = excluded.sort, published = excluded.published;
    when 'industry' then
      insert into public.industries (id, slug, name, summary, seo, sections, sort, published)
      values (rid, p ->> 'slug', btrim(p ->> 'name'), btrim(p ->> 'summary'), public._seo_of(p),
              coalesce(p -> 'sections', '[]'::jsonb), coalesce((p ->> 'sort')::int, 0),
              coalesce((p ->> 'published')::boolean, true))
      on conflict (id) do update
        set slug = excluded.slug, name = excluded.name, summary = excluded.summary, seo = excluded.seo,
            sections = excluded.sections, sort = excluded.sort, published = excluded.published;
    when 'case_study' then
      insert into public.case_studies (id, slug, title, client_name, summary, cover_media_id, facts, sections,
                                       service_ids, industry_ids, published_at, seo, published)
      values (rid, p ->> 'slug', btrim(p ->> 'title'), nullif(btrim(p ->> 'client_name'), ''), btrim(p ->> 'summary'),
              nullif(p ->> 'cover_media_id', '')::uuid,
              jsonb_build_object(
                'duration', nullif(btrim(p -> 'facts' ->> 'duration'), ''),
                'industry', nullif(btrim(p -> 'facts' ->> 'industry'), ''),
                'services', nullif(btrim(p -> 'facts' ->> 'services'), ''),
                'technologies', coalesce(p -> 'facts' -> 'technologies', '[]'::jsonb)),
              coalesce(p -> 'sections', '[]'::jsonb), public._uuid_array(p, 'service_ids'),
              public._uuid_array(p, 'industry_ids'), coalesce((p ->> 'published_at')::timestamptz, now()),
              public._seo_of(p), coalesce((p ->> 'published')::boolean, true))
      on conflict (id) do update
        set slug = excluded.slug, title = excluded.title, client_name = excluded.client_name,
            summary = excluded.summary, cover_media_id = excluded.cover_media_id, facts = excluded.facts,
            sections = excluded.sections, service_ids = excluded.service_ids, industry_ids = excluded.industry_ids,
            published_at = excluded.published_at, seo = excluded.seo, published = excluded.published;
    when 'post' then
      insert into public.posts (id, slug, title, excerpt, cover_media_id, author_id, body, tag_ids, service_ids,
                                industry_ids, published_at, reading_minutes, seo, published)
      values (rid, p ->> 'slug', btrim(p ->> 'title'), btrim(p ->> 'excerpt'), nullif(p ->> 'cover_media_id', '')::uuid,
              nullif(p ->> 'author_id', '')::uuid, p -> 'body', public._uuid_array(p, 'tag_ids'),
              public._uuid_array(p, 'service_ids'), public._uuid_array(p, 'industry_ids'),
              coalesce((p ->> 'published_at')::timestamptz, now()), public._reading_minutes(p -> 'body'),
              public._seo_of(p), coalesce((p ->> 'published')::boolean, true))
      on conflict (id) do update
        set slug = excluded.slug, title = excluded.title, excerpt = excluded.excerpt,
            cover_media_id = excluded.cover_media_id, author_id = excluded.author_id, body = excluded.body,
            tag_ids = excluded.tag_ids, service_ids = excluded.service_ids, industry_ids = excluded.industry_ids,
            published_at = excluded.published_at, reading_minutes = excluded.reading_minutes,
            seo = excluded.seo, published = excluded.published;
  end case;

  if tag_kind is not null then
    tags := tags || (tag_kind || ':' || (p ->> 'slug'));
    if old_slug is not null and old_slug <> p ->> 'slug' then
      tags := tags || (tag_kind || ':' || old_slug);
      -- The old URL keeps working: 301 to the new one (record_redirect revalidates 'redirects').
      perform public.record_redirect(prefix || old_slug, prefix || (p ->> 'slug'));
    end if;
  end if;
  return tags;
end;
$$;

revoke execute on function public._apply_catalog(public.publish_queue) from public, anon, authenticated;

alter function public._apply_entity(public.publish_queue) rename to _apply_entity_base;

create or replace function public._apply_entity(q public.publish_queue)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
begin
  if q.entity_type in ('service_category', 'service', 'industry', 'case_study', 'post', 'tag') then
    return public._apply_catalog(q);
  end if;
  return public._apply_entity_base(q);
end;
$$;

revoke execute on function public._apply_entity(public.publish_queue) from public, anon, authenticated;
revoke execute on function public._apply_entity_base(public.publish_queue) from public, anon, authenticated;

alter function public._tags_for(text, text) rename to _tags_for_base;

create or replace function public._tags_for(p_type text, p_key text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'service_category' then array['service-categories', 'services']
    when 'service' then array['services']
    when 'industry' then array['industries']
    when 'case_study' then array['case-studies']
    when 'post' then array['posts']
    when 'tag' then array['tags', 'posts']
    else public._tags_for_base(p_type, p_key)
  end;
$$;

-- ── Media usage covers the catalogue ─────────────────────────────────────

alter function public.media_usage(uuid) rename to _media_usage_base;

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
  if not public.is_admin() then
    raise exception 'Only admins can see where media is used.' using errcode = '42501';
  end if;
  return query select * from public._media_usage_base(p_media_id);
  return query
    select 'service', s.id::text, s.title from public.services s
     where s.sections::text like '%' || needle || '%' or s.seo ->> 'og_image_media_id' = needle
    union all
    select 'industry', i.id::text, i.name from public.industries i
     where i.sections::text like '%' || needle || '%' or i.seo ->> 'og_image_media_id' = needle
    union all
    select 'case_study', c.id::text, c.title from public.case_studies c
     where c.cover_media_id = p_media_id or c.sections::text like '%' || needle || '%'
        or c.seo ->> 'og_image_media_id' = needle
    union all
    select 'post', po.id::text, po.title from public.posts po
     where po.cover_media_id = p_media_id or po.body::text like '%' || needle || '%'
        or po.seo ->> 'og_image_media_id' = needle;
end;
$$;

revoke execute on function public._media_usage_base(uuid) from public, anon, authenticated;
revoke execute on function public.media_usage(uuid) from public, anon;
grant execute on function public.media_usage(uuid) to authenticated;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._validate_sections(jsonb)', 'public._validate_sections_base(jsonb)',
    'public._validate_payload(text, text, text, jsonb)', 'public._validate_payload_base(text, text, text, jsonb)',
    'public._validate_catalog(text, text, text, jsonb)', 'public._check_slug(jsonb, int, text)',
    'public._check_seo(jsonb)', 'public._check_slug_free(text, text, uuid, text)',
    'public._reading_minutes(jsonb)', 'public._uuid_array(jsonb, text)', 'public._seo_of(jsonb)',
    'public._tags_for(text, text)', 'public._tags_for_base(text, text)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
