-- Phase 4: analytics and SEO settings, the lead email recipient, IndexNow
-- pings on publish, and SQL views for the admin's SEO tools.

-- ── site_settings: analytics + lead recipient ────────────────────────────

alter table public.site_settings
  add column analytics jsonb not null default '{"ga4_id": null, "gtm_id": null}'::jsonb
    check (jsonb_typeof(analytics) = 'object'),
  -- Where new-lead emails go; null falls back to contact.emails.sales.
  add column lead_recipient text check (lead_recipient is null or (char_length(lead_recipient) <= 254
                                         and lead_recipient ~* '^[^@[:space:]]+@[^@[:space:]]+\.[a-z]{2,}$'));

-- Phase 4 keys inside site_settings (same rules as the public site reads).
create or replace function public._check_site_extras(p jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  a jsonb := coalesce(p -> 'analytics', '{}'::jsonb);
  s jsonb := coalesce(p -> 'seo', '{}'::jsonb);
begin
  if jsonb_typeof(a) <> 'object' then
    raise exception 'Analytics settings must be an object.' using errcode = 'P0422';
  end if;
  if a ->> 'ga4_id' is not null and (a ->> 'ga4_id') !~ '^G-[A-Z0-9]{4,16}$' then
    raise exception 'The GA4 id looks like G-XXXXXXXXXX.' using errcode = 'P0422';
  end if;
  if a ->> 'gtm_id' is not null and (a ->> 'gtm_id') !~ '^GTM-[A-Z0-9]{4,12}$' then
    raise exception 'The GTM id looks like GTM-XXXXXXX.' using errcode = 'P0422';
  end if;
  if s ->> 'google_site_verification' is not null and (s ->> 'google_site_verification') !~ '^[A-Za-z0-9_-]{10,100}$' then
    raise exception 'The Google verification token is 10–100 letters, digits, - or _.' using errcode = 'P0422';
  end if;
  if s ->> 'indexnow_key' is not null and (s ->> 'indexnow_key') !~ '^[a-f0-9]{32}$' then
    raise exception 'The IndexNow key is 32 lower-case hex characters.' using errcode = 'P0422';
  end if;
  if char_length(coalesce(s ->> 'llms_intro', '')) > 2000 then
    raise exception 'The llms.txt intro is at most 2000 characters.' using errcode = 'P0422';
  end if;
  if p ->> 'lead_recipient' is not null and (p ->> 'lead_recipient') !~* '^[^@[:space:]]+@[^@[:space:]]+\.[a-z]{2,}$' then
    raise exception 'The lead email recipient must be an email address.' using errcode = 'P0422';
  end if;
end;
$$;

alter function public._validate_payload(text, text, text, jsonb) rename to _validate_payload_v4;

create or replace function public._validate_payload(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_type = 'site_settings' then
    perform public._check_site_extras(p_payload);
  end if;
  perform public._validate_payload_v4(p_type, p_key, p_action, p_payload);
end;
$$;

alter function public._apply_entity(public.publish_queue) rename to _apply_entity_v4;

create or replace function public._apply_entity(q public.publish_queue)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  tags text[];
begin
  tags := public._apply_entity_v4(q);
  if q.entity_type = 'site_settings' then
    update public.site_settings
       set analytics = jsonb_build_object(
             'ga4_id', nullif(q.payload -> 'analytics' ->> 'ga4_id', ''),
             'gtm_id', nullif(q.payload -> 'analytics' ->> 'gtm_id', '')),
           lead_recipient = nullif(btrim(q.payload ->> 'lead_recipient'), '')
     where id = 1;
  end if;
  return tags;
end;
$$;

-- ── Vault names used by scripts/sync-secrets.mjs ─────────────────────────

create or replace function public.upsert_vault_secret(p_name text, p_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
begin
  if p_name not in ('revalidate_url', 'revalidate_secret', 'lead_submit_secret', 'lead_notify_url',
                    'lead_notify_secret', 'site_env', 'site_url') then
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

revoke execute on function public.upsert_vault_secret(text, text) from public, anon, authenticated;
grant execute on function public.upsert_vault_secret(text, text) to service_role;

-- ── IndexNow: ping search engines when a public page is published ────────

/** Public path a revision publishes, or null (no detail page, or a delete). */
create or replace function public._public_path_of(p_type text, p jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'page' then p ->> 'path'
    when 'service' then '/services/' || (p ->> 'slug')
    when 'industry' then '/industries/' || (p ->> 'slug')
    when 'case_study' then '/case-studies/' || (p ->> 'slug')
    when 'post' then '/blog/' || (p ->> 'slug')
  end;
$$;

/**
 * After each published revision: one IndexNow POST for its URL. Only in
 * production (Vault site_env), with a site URL (Vault site_url) and a valid
 * site_settings.seo.indexnow_key. The key file is served at /<key>.txt.
 */
create or replace function public._indexnow_on_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  key   text;
  env   text;
  site  text;
  path  text;
begin
  if new.action <> 'upsert' then
    return new;
  end if;
  path := public._public_path_of(new.entity_type, new.payload);
  if path is null or (new.payload ? 'published' and (new.payload ->> 'published')::boolean is false)
     or coalesce((new.payload -> 'seo' ->> 'noindex')::boolean, false) then
    return new;
  end if;
  select seo ->> 'indexnow_key' into key from public.site_settings where id = 1;
  select decrypted_secret into env from vault.decrypted_secrets where name = 'site_env';
  select rtrim(decrypted_secret, '/') into site from vault.decrypted_secrets where name = 'site_url';
  if key is null or key !~ '^[a-f0-9]{32}$' or env is distinct from 'production' or site !~ '^https://' then
    return new;
  end if;
  perform net.http_post(
    url := 'https://api.indexnow.org/indexnow',
    body := jsonb_build_object(
      'host', regexp_replace(site, '^https://([^/]+).*$', '\1'),
      'key', key,
      'keyLocation', site || '/' || key || '.txt',
      'urlList', jsonb_build_array(site || case when path = '/' then '' else path end)),
    headers := jsonb_build_object('content-type', 'application/json; charset=utf-8'),
    timeout_milliseconds := 10000
  );
  return new;
end;
$$;

create trigger revisions_indexnow
  after insert on public.revisions
  for each row execute function public._indexnow_on_revision();

-- ── SEO views (published content only; admins only) ──────────────────────

-- Every string under an "href" or "url" key that is a site path.
create or replace function public._internal_links(doc jsonb)
returns setof text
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
  select distinct val #>> '{}'
  from walk
  where jsonb_typeof(val) = 'string' and key in ('href', 'url') and (val #>> '{}') ~ '^/(?!/)';
$$;

/** Every public page: live pages and published catalogue detail pages. */
create view public.seo_link_targets with (security_invoker = true) as
  select 'page'::text as kind, p.id, p.path, p.title from public.pages p
  union all
  select 'service', s.id, '/services/' || s.slug, s.title from public.services s where s.published
  union all
  select 'industry', i.id, '/industries/' || i.slug, i.name from public.industries i where i.published
  union all
  select 'case_study', c.id, '/case-studies/' || c.slug, c.title from public.case_studies c where c.published
  union all
  select 'post', b.id, '/blog/' || b.slug, b.title from public.posts b where b.published;

/** Every internal link in published content, with where it sits. */
create view public.seo_internal_links with (security_invoker = true) as
  select 'global'::text as source_kind, null::uuid as source_id, 'Global: ' || g.key as source_label, l.href
    from public.globals g, public._internal_links(g.data) as l(href)
  union all
  select 'page', p.id, p.path, l.href from public.pages p, public._internal_links(p.sections) as l(href)
  union all
  select 'service', s.id, '/services/' || s.slug, l.href
    from public.services s, public._internal_links(s.sections) as l(href) where s.published
  union all
  select 'industry', i.id, '/industries/' || i.slug, l.href
    from public.industries i, public._internal_links(i.sections) as l(href) where i.published
  union all
  select 'case_study', c.id, '/case-studies/' || c.slug, l.href
    from public.case_studies c, public._internal_links(c.sections) as l(href) where c.published
  union all
  select 'post', b.id, '/blog/' || b.slug, l.href
    from public.posts b, public._internal_links(b.body) as l(href) where b.published;

/** Public pages nothing links to (the home page is never an orphan). */
create view public.seo_orphan_pages with (security_invoker = true) as
  select t.kind, t.id, t.path, t.title
    from public.seo_link_targets t
   where t.path <> '/'
     and not exists (select 1 from public.seo_internal_links l where l.href = t.path);

/** Internal links that lead nowhere (no page and no redirect). */
create view public.seo_broken_links with (security_invoker = true) as
  select l.source_kind, l.source_id, l.source_label, l.href
    from public.seo_internal_links l
   where not exists (select 1 from public.seo_link_targets t where t.path = l.href)
     and not exists (select 1 from public.redirects r where r.source_path = l.href);

do $$
declare
  v text;
begin
  foreach v in array array['seo_link_targets', 'seo_internal_links', 'seo_orphan_pages', 'seo_broken_links'] loop
    execute format('revoke all on public.%I from anon, authenticated', v);
    execute format('grant select on public.%I to authenticated', v);
  end loop;
end;
$$;

/** Admin-only access to the views (RLS can't apply to a view; this gate can). */
create or replace function public.seo_report(p_kind text)
returns table (kind text, id uuid, path text, title text, href text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_admin();
  if p_kind = 'orphans' then
    return query select o.kind, o.id, o.path, o.title, null::text from public.seo_orphan_pages o order by o.path;
  elsif p_kind = 'broken' then
    return query select b.source_kind, b.source_id, b.source_label, null::text, b.href
                   from public.seo_broken_links b order by b.href, b.source_label;
  else
    raise exception 'Unknown report "%".', p_kind using errcode = 'P0422';
  end if;
end;
$$;

-- The views are read through seo_report() only.
do $$
declare
  v text;
begin
  foreach v in array array['seo_link_targets', 'seo_internal_links', 'seo_orphan_pages', 'seo_broken_links'] loop
    execute format('revoke all on public.%I from authenticated', v);
  end loop;
end;
$$;

revoke execute on function public.seo_report(text) from public, anon;
grant execute on function public.seo_report(text) to authenticated;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._check_site_extras(jsonb)', 'public._validate_payload(text, text, text, jsonb)',
    'public._validate_payload_v4(text, text, text, jsonb)', 'public._apply_entity(public.publish_queue)',
    'public._apply_entity_v4(public.publish_queue)', 'public._public_path_of(text, jsonb)',
    'public._indexnow_on_revision()', 'public._internal_links(jsonb)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
