-- New section layouts, part 3 (packages/content/src/design.ts, blocks.ts):
--   hero  layouts standard | panels (photo panels): the hero is the first panel and `slides`
--         adds up to 4 more, each a label, headline, text, photo, focal point and button.
--
-- _check_section_design is replaced with the hero's layouts. The current validator stays as
-- _validate_sections_v6; the new _validate_sections checks the hero's slides (and that photo
-- panels have at least 2), then hands every section down the chain.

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
    when 'hero' then array['standard', 'panels']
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

alter function public._validate_sections(jsonb) rename to _validate_sections_v6;

create or replace function public._validate_sections(p_sections jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  s     jsonb;
  d     jsonb;
  slide jsonb;
  n     int := 0;
  i     int;
  at    text;
begin
  if jsonb_typeof(p_sections) = 'array' then
    for s in select * from jsonb_array_elements(p_sections) loop
      n := n + 1;
      d := s -> 'data';
      if s ->> 'type' <> 'hero' or jsonb_typeof(d) is distinct from 'object' then
        continue;
      end if;
      if coalesce(jsonb_typeof(d -> 'slides'), 'null') <> 'null' then
        perform public._check_count(d, 'slides', 0, 4, format('Section %s panels', n));
        i := 0;
        for slide in select * from jsonb_array_elements(d -> 'slides') loop
          i := i + 1;
          at := format('Section %s panel %s', n, i + 1);
          if jsonb_typeof(slide) is distinct from 'object' then
            raise exception '% must be an object.', at using errcode = 'P0422';
          end if;
          perform public._check_text(slide, 'label', 40, true, at || ' label');
          perform public._check_text(slide, 'headline', 120, true, at || ' headline');
          perform public._check_text(slide, 'text', 300, false, at || ' text');
          perform public._check_media(slide, 'image', true, at || ' image');
          if coalesce(jsonb_typeof(slide -> 'focal'), 'null') <> 'null'
             and (jsonb_typeof(slide -> 'focal') <> 'object'
                  or jsonb_typeof(slide -> 'focal' -> 'x') is distinct from 'number'
                  or jsonb_typeof(slide -> 'focal' -> 'y') is distinct from 'number'
                  or (slide -> 'focal' ->> 'x')::numeric not between 0 and 100
                  or (slide -> 'focal' ->> 'y')::numeric not between 0 and 100) then
            raise exception '% focal point must be two numbers from 0 to 100.', at using errcode = 'P0422';
          end if;
          if coalesce(jsonb_typeof(slide -> 'link'), 'null') <> 'null' then
            if jsonb_typeof(slide -> 'link') <> 'object' then
              raise exception '% button must have a label and a link.', at using errcode = 'P0422';
            end if;
            perform public._check_text(slide -> 'link', 'label', 60, true, at || ' button label');
            perform public._check_href(slide -> 'link', 'href', true, at || ' button link');
          end if;
        end loop;
      end if;
      if d -> 'design' ->> 'layout' = 'panels'
         and (jsonb_typeof(d -> 'slides') is distinct from 'array' or jsonb_array_length(d -> 'slides') < 2) then
        raise exception 'Section % photo panels need at least 2 more panels.', n using errcode = 'P0422';
      end if;
    end loop;
  end if;
  perform public._validate_sections_v6(p_sections);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._check_section_design(text, jsonb, int)',
    'public._validate_sections(jsonb)', 'public._validate_sections_v6(jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
