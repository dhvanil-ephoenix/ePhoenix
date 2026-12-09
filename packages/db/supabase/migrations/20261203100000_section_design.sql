-- Section design options and four new blocks (packages/content/src/design.ts, blocks.ts).
--
-- Every section may carry data.design (null or absent: as designed):
--   tone      light | tint | dark          the panel behind the section
--   spacing   compact | normal | roomy     the space around it
--   head      split | stacked              its heading beside or above the intro
--   layout    one of the block's layouts   (cards: grid | carousel | expand | bento, …)
--   navLabel  ≤ 40 characters              its entry in the page's jump-nav
-- Two existing blocks gain an optional field: cta_banner.image and lead_form.testimonialId.
-- New block types: tabs, accordion, comparison and jump_nav (at most one per page).
--
-- The current validator stays as _validate_sections_v4; the new _validate_sections checks the
-- design of every section and the new types, then hands the other sections down the chain.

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
    when 'collection_grid' then array['list', 'carousel']
    when 'logo_wall' then array['marquee', 'grid', 'captioned']
    when 'cta_banner' then array['poster', 'band', 'media', 'aside']
    when 'tabs' then array['vertical', 'horizontal']
    when 'accordion' then array['split', 'stacked']
    when 'jump_nav' then array['rail', 'bar']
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
    else
      perform public._check_text(item, 'title', 120, true, at || ' title');
    end if;
    if not public._is_rich_text(item -> 'body') then
      raise exception '% text is not rich text.', at using errcode = 'P0422';
    end if;
  end loop;
end;
$$;

alter function public._validate_sections(jsonb) rename to _validate_sections_v4;

create or replace function public._validate_sections(p_sections jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  s    jsonb;
  d    jsonb;
  row  jsonb;
  kind text;
  n    int := 0;
  navs int := 0;
  i    int;
  rest jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_sections) is distinct from 'array' then
    perform public._validate_sections_v4(p_sections);
    return;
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
    if jsonb_typeof(s) = 'object' and jsonb_typeof(d) = 'object' then
      perform public._check_section_design(kind, d, n);
    end if;

    if kind in ('tabs', 'accordion', 'comparison', 'jump_nav') then
      if not public._is_uuid(s ->> 'id') or jsonb_typeof(d) is distinct from 'object'
         or (s ? 'hidden' and jsonb_typeof(s -> 'hidden') <> 'boolean') then
        raise exception 'Section % needs an id, hidden and data.', n using errcode = 'P0422';
      end if;
      perform public._check_heading_style(d, n);
      case kind
        when 'tabs' then
          perform public._check_text(d, 'eyebrow', 60, false, format('Section %s eyebrow', n));
          perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
          perform public._check_text(d, 'intro', 400, false, format('Section %s intro', n));
          perform public._check_count(d, 'items', 2, 10, format('Section %s tabs', n));
          perform public._check_panels(d -> 'items', kind, n);
        when 'accordion' then
          perform public._check_text(d, 'eyebrow', 60, false, format('Section %s eyebrow', n));
          perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
          perform public._check_text(d, 'intro', 400, false, format('Section %s intro', n));
          perform public._check_media(d, 'image', false, format('Section %s image', n));
          if jsonb_typeof(d -> 'firstOpen') is distinct from 'boolean' then
            raise exception 'Section % needs “open the first item” on or off.', n using errcode = 'P0422';
          end if;
          perform public._check_count(d, 'items', 1, 20, format('Section %s items', n));
          perform public._check_panels(d -> 'items', kind, n);
        when 'comparison' then
          perform public._check_text(d, 'eyebrow', 60, false, format('Section %s eyebrow', n));
          perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
          perform public._check_text(d, 'intro', 400, false, format('Section %s intro', n));
          perform public._check_text(d, 'columnA', 60, true, format('Section %s first column', n));
          perform public._check_text(d, 'columnB', 60, true, format('Section %s second column', n));
          perform public._check_text(d, 'columnC', 60, false, format('Section %s third column', n));
          perform public._check_enum(d, 'highlight', array['a', 'b', 'c'], false,
            format('Section %s stand-out column', n));
          perform public._check_count(d, 'rows', 1, 12, format('Section %s rows', n));
          i := 0;
          for row in select * from jsonb_array_elements(d -> 'rows') loop
            i := i + 1;
            if jsonb_typeof(row) is distinct from 'object' then
              raise exception 'Section % row % must be an object.', n, i using errcode = 'P0422';
            end if;
            perform public._check_text(row, 'label', 80, true, format('Section %s row %s label', n, i));
            perform public._check_text(row, 'a', 300, false, format('Section %s row %s', n, i));
            perform public._check_text(row, 'b', 300, false, format('Section %s row %s', n, i));
            perform public._check_text(row, 'c', 300, false, format('Section %s row %s', n, i));
          end loop;
        when 'jump_nav' then
          navs := navs + 1;
          perform public._check_text(d, 'label', 40, false, format('Section %s label', n));
          if coalesce(jsonb_typeof(d -> 'cta'), 'null') <> 'null'
             and (jsonb_typeof(d -> 'cta') <> 'object' or d -> 'cta' ->> 'href' is null) then
            raise exception 'Section % button needs a link.', n using errcode = 'P0422';
          end if;
      end case;
    else
      if kind = 'cta_banner' and jsonb_typeof(d) = 'object' then
        perform public._check_media(d, 'image', false, format('Section %s image', n));
      end if;
      if kind = 'lead_form' and jsonb_typeof(d) = 'object'
         and coalesce(jsonb_typeof(d -> 'testimonialId'), 'null') <> 'null'
         and (not public._is_uuid(d ->> 'testimonialId')
              or not exists (select 1 from public.testimonials t where t.id = (d ->> 'testimonialId')::uuid)) then
        raise exception 'Section % shows a client quote that does not exist.', n using errcode = 'P0422';
      end if;
      rest := rest || jsonb_build_array(s);
    end if;
  end loop;
  if navs > 1 then
    raise exception 'A page holds at most one jump-nav.' using errcode = 'P0422';
  end if;
  perform public._validate_sections_v4(rest);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._check_section_design(text, jsonb, int)', 'public._check_panels(jsonb, text, int)',
    'public._validate_sections(jsonb)', 'public._validate_sections_v4(jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
