-- New section layouts, part 5 (packages/content/src/design.ts, catalog.ts):
--   case_studies  gains the showcase layout (a row of cards; the open one widens)
--   case studies  gain a short clip (video_media_id, a video in the media library, played muted on
--                 the showcase card) and a full video link (video_url, YouTube or Vimeo, opened in
--                 a popup)
--
-- _check_section_design is replaced. The two columns go through the whole catalogue path, as the
-- industry icon did: _validate_catalog and _apply_catalog are wrapped again (the previous ones stay
-- as _v2), _live_payload lists the columns so versions and restores carry them, and media_usage
-- counts the clip (the previous one stays as _media_usage_v4).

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
    when 'hero' then array['standard', 'panels']
    when 'cards' then array['grid', 'carousel', 'expand', 'bento']
    when 'process' then array['rows', 'columns']
    when 'highlights' then array['dial', 'columns']
    when 'text_media' then array['inset', 'bleed']
    when 'testimonials' then array['track', 'carousel']
    when 'case_studies' then array['strips', 'carousel', 'showcase']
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

-- ── The case-study clip and video link ───────────────────────────────────

alter table public.case_studies
  add column video_media_id uuid references public.media (id) on delete restrict,
  add column video_url text check (video_url is null or public._is_embed(video_url, 'video'));

comment on column public.case_studies.video_media_id is
  'A short muted clip (a video in the media library) played on the showcase card.';
comment on column public.case_studies.video_url is
  'The full video: a YouTube or Vimeo link, opened in a popup.';

alter function public._validate_catalog(text, text, text, jsonb) rename to _validate_catalog_v2;

create or replace function public._validate_catalog(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  perform public._validate_catalog_v2(p_type, p_key, p_action, p_payload);
  if p_type = 'case_study' and p_action <> 'delete' then
    perform public._check_video(p_payload, 'video_media_id', false, 'Short video');
    perform public._check_text(p_payload, 'video_url', 1000, false, 'Video link');
    if coalesce(btrim(p_payload ->> 'video_url'), '') <> ''
       and not public._is_embed(btrim(p_payload ->> 'video_url'), 'video') then
      raise exception 'Video link must be a YouTube or Vimeo link.' using errcode = 'P0422';
    end if;
  end if;
end;
$$;

alter function public._apply_catalog(public.publish_queue) rename to _apply_catalog_v2;

create or replace function public._apply_catalog(q public.publish_queue)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  tags text[];
begin
  tags := public._apply_catalog_v2(q);
  if q.entity_type = 'case_study' and q.action <> 'delete' then
    update public.case_studies
       set video_media_id = nullif(q.payload ->> 'video_media_id', '')::uuid,
           video_url = nullif(btrim(q.payload ->> 'video_url'), '')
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
    when 'case_study'       then tbl := 'case_studies';       keys := array['slug', 'title', 'client_name', 'summary', 'cover_media_id', 'video_media_id', 'video_url', 'facts', 'sections', 'service_ids', 'industry_ids', 'published_at', 'seo', 'published'];
    when 'post'             then tbl := 'posts';              keys := array['slug', 'title', 'excerpt', 'cover_media_id', 'author_id', 'body', 'tag_ids', 'service_ids', 'industry_ids', 'published_at', 'seo', 'published'];
    when 'section_template' then tbl := 'section_templates';  keys := array['name', 'sections'];
    else
      return null;
  end case;
  execute format('select to_jsonb(t) from public.%I t where t.id = $1', tbl) into r using p_key::uuid;
  return public._pick(r, keys);
end;
$$;

alter function public.media_usage(uuid) rename to _media_usage_v4;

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
  return query select * from public._media_usage_v4(p_media_id);
  -- Case studies already listed for their cover, sections or share image are not listed twice.
  return query
    select 'case_study', c.id::text, c.title from public.case_studies c
     where c.video_media_id = p_media_id
       and c.cover_media_id is distinct from p_media_id
       and c.sections::text not like '%' || needle || '%'
       and c.seo ->> 'og_image_media_id' is distinct from needle;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._check_section_design(text, jsonb, int)',
    'public._validate_catalog(text, text, text, jsonb)', 'public._validate_catalog_v2(text, text, text, jsonb)',
    'public._apply_catalog(public.publish_queue)', 'public._apply_catalog_v2(public.publish_queue)',
    'public._live_payload(text, text)', 'public._media_usage_v4(uuid)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;

revoke execute on function public.media_usage(uuid) from public, anon;
grant execute on function public.media_usage(uuid) to authenticated;
