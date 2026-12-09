-- Section templates (packages/content catalog.ts: section_template) and shared sections
-- (blocks.ts: shared_section).
--
--   * A template is one section saved under a name. Editors add it to a page as a copy, or as a
--     shared section that shows the template as it is now.
--   * Templates go through the publishing queue like everything else (draft, preview, publish).
--     Publishing one revalidates the site's 'section-templates' tag, which every page showing a
--     shared section depends on.
--   * A template never holds a shared section (nothing nests), and one that is in use cannot be
--     deleted: the error names the pages that use it.
--
-- Chain links extended here: _validate_payload, _validate_sections, _apply_entity, _tags_for,
-- media_usage (each renamed and wrapped, as in the earlier migrations).

-- ── The table ───────────────────────────────────────────────────────────

create table public.section_templates (
  id          uuid primary key,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  sections    jsonb not null default '[]'::jsonb check (jsonb_typeof(sections) = 'array'),
  updated_at  timestamptz not null default now()
);
create index section_templates_name_idx on public.section_templates (name, id);

create trigger section_templates_touch before update on public.section_templates
  for each row execute function public.touch_updated_at();
alter table public.section_templates enable row level security;
revoke insert, update, delete, truncate on public.section_templates from anon, authenticated;
grant select on public.section_templates to anon, authenticated;
-- The site renders shared sections from published templates; there is nothing private in one.
create policy "anyone reads section templates" on public.section_templates
  for select to anon, authenticated using (true);

alter table public.publish_queue drop constraint publish_queue_entity_type_check;
alter table public.publish_queue add constraint publish_queue_entity_type_check check (entity_type in (
  'site_settings', 'global', 'redirect',
  'page', 'testimonial', 'faq', 'client', 'stat', 'team_member', 'author',
  'service_category', 'service', 'industry', 'case_study', 'post', 'tag',
  'section_template'));

-- ── Where a template is used ────────────────────────────────────────────

-- The live pages and catalogue rows whose sections show the template (a shared_section).
create or replace function public._template_usage(p_template_id uuid)
returns table (entity_type text, label text)
language sql
stable
set search_path = ''
as $$
  with needle as (
    select jsonb_build_array(jsonb_build_object(
      'type', 'shared_section', 'data', jsonb_build_object('templateId', p_template_id::text))) as v
  )
  select 'page', p.title from public.pages p, needle where p.sections @> needle.v
  union all
  select 'service', s.title from public.services s, needle where s.sections @> needle.v
  union all
  select 'industry', i.name from public.industries i, needle where i.sections @> needle.v
  union all
  select 'case_study', c.title from public.case_studies c, needle where c.sections @> needle.v;
$$;

-- ── Validation ──────────────────────────────────────────────────────────

create or replace function public._validate_section_template(p_key text, p_action text, p jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  bad   text;
  used  text;
begin
  if not public._is_uuid(p_key) then
    raise exception 'The entity key must be the row id (a uuid).' using errcode = 'P0422';
  end if;
  if p ? 'id' and p ->> 'id' <> p_key then
    raise exception 'The payload id does not match the entity key.' using errcode = 'P0422';
  end if;
  if p_action = 'delete' then
    select string_agg(label, ', ') into used
      from (select label from public._template_usage(p_key::uuid) order by label limit 5) u;
    if used is not null then
      raise exception 'This template is used on: %. Remove those shared sections first.', used
        using errcode = 'P0409';
    end if;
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
  perform public._check_text(p, 'name', 80, true, 'Name');
  if jsonb_typeof(p -> 'sections') is distinct from 'array' or jsonb_array_length(p -> 'sections') <> 1 then
    raise exception 'A template holds exactly one section.' using errcode = 'P0422';
  end if;
  if p -> 'sections' -> 0 ->> 'type' = 'shared_section' then
    raise exception 'A template cannot hold a shared section.' using errcode = 'P0422';
  end if;
  perform public._validate_sections(p -> 'sections');
end;
$$;

alter function public._validate_payload(text, text, text, jsonb) rename to _validate_payload_v5;

create or replace function public._validate_payload(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_type = 'section_template' then
    perform public._validate_section_template(p_key, p_action, p_payload);
    return;
  end if;
  perform public._validate_payload_v5(p_type, p_key, p_action, p_payload);
end;
$$;

-- Sections: a shared section points at a template that exists; the rest go down the chain.
alter function public._validate_sections(jsonb) rename to _validate_sections_v3;

create or replace function public._validate_sections(p_sections jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  s    jsonb;
  n    int := 0;
  rest jsonb := '[]'::jsonb;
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
    if s ->> 'type' = 'shared_section' then
      if not public._is_uuid(s ->> 'id') or jsonb_typeof(s -> 'data') is distinct from 'object'
         or (s ? 'hidden' and jsonb_typeof(s -> 'hidden') <> 'boolean') then
        raise exception 'Section % needs an id, hidden and data.', n using errcode = 'P0422';
      end if;
      if not public._is_uuid(s -> 'data' ->> 'templateId')
         or not exists (select 1 from public.section_templates t where t.id = (s -> 'data' ->> 'templateId')::uuid) then
        raise exception 'Section % shows a template that does not exist (publish the template first).', n
          using errcode = 'P0422';
      end if;
    else
      rest := rest || jsonb_build_array(s);
    end if;
  end loop;
  perform public._validate_sections_v3(rest);
end;
$$;

-- ── Publishing ──────────────────────────────────────────────────────────

alter function public._apply_entity(public.publish_queue) rename to _apply_entity_v5;

create or replace function public._apply_entity(q public.publish_queue)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  p jsonb := q.payload;
begin
  if q.entity_type <> 'section_template' then
    return public._apply_entity_v5(q);
  end if;
  if q.action = 'delete' then
    delete from public.section_templates where id = q.entity_key::uuid;
  else
    insert into public.section_templates (id, name, sections)
    values (q.entity_key::uuid, btrim(p ->> 'name'), p -> 'sections')
    on conflict (id) do update set name = excluded.name, sections = excluded.sections;
  end if;
  return array['section-templates'];
end;
$$;

alter function public._tags_for(text, text) rename to _tags_for_v2;

create or replace function public._tags_for(p_type text, p_key text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_type
    when 'section_template' then array['section-templates']
    else public._tags_for_v2(p_type, p_key)
  end;
$$;

-- ── Media usage covers templates ────────────────────────────────────────

alter function public.media_usage(uuid) rename to _media_usage_v2;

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
  return query select * from public._media_usage_v2(p_media_id);
  return query
    select 'section_template', t.id::text, t.name from public.section_templates t
     where t.sections::text like '%' || needle || '%';
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._template_usage(uuid)', 'public._validate_section_template(text, text, jsonb)',
    'public._validate_payload(text, text, text, jsonb)', 'public._validate_payload_v5(text, text, text, jsonb)',
    'public._validate_sections(jsonb)', 'public._validate_sections_v3(jsonb)',
    'public._apply_entity(public.publish_queue)', 'public._apply_entity_v5(public.publish_queue)',
    'public._tags_for(text, text)', 'public._tags_for_v2(text, text)',
    'public._media_usage_v2(uuid)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
revoke execute on function public.media_usage(uuid) from public, anon;
grant execute on function public.media_usage(uuid) to authenticated;
