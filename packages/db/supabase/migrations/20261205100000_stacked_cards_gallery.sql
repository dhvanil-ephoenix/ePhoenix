-- New section layouts, part 2 (packages/content/src/design.ts, blocks.ts, catalog.ts):
--   tabs             gains the stack layout (stacked cards); each item may carry an icon and a button
--   collection_grid  gains the gallery layout (industries or services as tall cards)
--   industries       gain an icon (icon_media_id), shown on the gallery
--
-- _check_section_design and _check_panels are replaced. The industry icon goes through the whole
-- catalogue path: _validate_catalog and _apply_catalog are wrapped (the previous ones stay as
-- _v1), _live_payload lists the column so versions and restores carry it, and media_usage counts
-- it (the previous one stays as _media_usage_v3).

create or replace function public._check_section_design(p_type text, p_data jsonb, p_n int)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  d       jsonb := p_data -> 'design';
  label   text := format('Section %s', p_n);
  layouts text[];
begin
  if d is null or jsonb_typeof(d) = 'null' then
    return;
  end if;
  if jsonb_typeof(d) <> 'object' then
    raise exception '% design must be a set of options.', label using errcode = 'P0422';
  end if;
  perform public._check_enum(d, 'tone', array['light', 'tint', 'dark'], false, label || ' background');
  perform public._check_enum(d, 'spacing', array['compact', 'normal', 'roomy'], false, label || ' spacing');
  perform public._check_enum(d, 'head', array['split', 'stacked'], false, label || ' heading layout');
  perform public._check_text(d, 'navLabel', 40, false, label || ' jump-nav label');
  layouts := case p_type
    when 'cards' then array['grid', 'carousel', 'expand', 'bento']
    when 'process' then array['rows', 'columns']
    when 'highlights' then array['dial', 'columns']
    when 'text_media' then array['inset', 'bleed']
    when 'testimonials' then array['track', 'carousel']
    when 'case_studies' then array['strips', 'carousel']
    when 'collection_grid' then array['list', 'carousel', 'cards', 'gallery']
    when 'logo_wall' then array['marquee', 'grid', 'captioned']
    when 'cta_banner' then array['poster', 'band', 'media', 'aside']
    when 'tabs' then array['vertical', 'horizontal', 'stack']
    when 'accordion' then array['split', 'stacked']
    when 'jump_nav' then array['rail', 'bar']
    when 'stats' then array['grid', 'split']
  end;
  if layouts is null then
    if coalesce(jsonb_typeof(d -> 'layout'), 'null') <> 'null' then
      raise exception '% has no layouts to choose from.', label using errcode = 'P0422';
    end if;
  else
    perform public._check_enum(d, 'layout', layouts, false, label || ' layout');
  end if;
end;
$$;

-- The rich-text body and optional fields of each item of a tabs or accordion section.
create or replace function public._check_panels(p_items jsonb, p_kind text, p_n int)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  item jsonb;
  i    int := 0;
  at   text;
begin
  for item in select * from jsonb_array_elements(p_items) loop
    i := i + 1;
    at := format('Section %s item %s', p_n, i);
    if jsonb_typeof(item) is distinct from 'object' then
      raise exception '% must be an object.', at using errcode = 'P0422';
    end if;
    if p_kind = 'tabs' then
      perform public._check_text(item, 'label', 40, true, at || ' label');
      perform public._check_text(item, 'title', 120, false, at || ' title');
      perform public._check_media(item, 'image', false, at || ' image');
      perform public._check_media(item, 'icon', false, at || ' icon');
      if coalesce(jsonb_typeof(item -> 'link'), 'null') <> 'null' then
        if jsonb_typeof(item -> 'link') <> 'object' then
          raise exception '% button must have a label and a link.', at using errcode = 'P0422';
        end if;
        perform public._check_text(item -> 'link', 'label', 60, true, at || ' button label');
        perform public._check_href(item -> 'link', 'href', true, at || ' button link');
      end if;
    else
      perform public._check_text(item, 'title', 120, true, at || ' title');
    end if;
    if not public._is_rich_text(item -> 'body') then
      raise exception '% text is not rich text.', at using errcode = 'P0422';
    end if;
  end loop;
end;
$$;

-- ── The industry icon ────────────────────────────────────────────────────

alter table public.industries
  add column icon_media_id uuid references public.media (id) on delete restrict;

alter function public._validate_catalog(text, text, text, jsonb) rename to _validate_catalog_v1;

create or replace function public._validate_catalog(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  perform public._validate_catalog_v1(p_type, p_key, p_action, p_payload);
  if p_type = 'industry' and p_action <> 'delete' then
    perform public._check_media(p_payload, 'icon_media_id', false, 'Icon');
  end if;
end;
$$;

alter function public._apply_catalog(public.publish_queue) rename to _apply_catalog_v1;

create or replace function public._apply_catalog(q public.publish_queue)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  tags text[];
begin
  tags := public._apply_catalog_v1(q);
  if q.entity_type = 'industry' and q.action <> 'delete' then
    update public.industries
       set icon_media_id = nullif(q.payload ->> 'icon_media_id', '')::uuid
     where id = q.entity_key::uuid;
  end if;
  return tags;
end;
$$;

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
    when 'industry'         then tbl := 'industries';         keys := array['slug', 'name', 'summary', 'icon_media_id', 'seo', 'sections', 'sort', 'published'];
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

alter function public.media_usage(uuid) rename to _media_usage_v3;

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
  return query select * from public._media_usage_v3(p_media_id);
  -- Industries already listed for their sections or share image are not listed twice.
  return query
    select 'industry', i.id::text, i.name from public.industries i
     where i.icon_media_id = p_media_id
       and i.sections::text not like '%' || needle || '%'
       and i.seo ->> 'og_image_media_id' is distinct from needle;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._check_section_design(text, jsonb, int)', 'public._check_panels(jsonb, text, int)',
    'public._validate_catalog(text, text, text, jsonb)', 'public._validate_catalog_v1(text, text, text, jsonb)',
    'public._apply_catalog(public.publish_queue)', 'public._apply_catalog_v1(public.publish_queue)',
    'public._live_payload(text, text)', 'public._media_usage_v3(uuid)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
revoke execute on function public.media_usage(uuid) from public, anon;
grant execute on function public.media_usage(uuid) to authenticated;
