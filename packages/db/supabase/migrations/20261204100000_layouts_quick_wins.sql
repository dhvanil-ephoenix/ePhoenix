-- New section layouts, part 1 (packages/content/src/design.ts, blocks.ts):
--   stats            layouts grid | split (the heading beside the figures)
--   collection_grid  gains the cards layout (articles two by two)
--   lead_form        shows up to 6 client quotes (testimonialIds) instead of one (testimonialId)
--
-- _check_section_design is replaced with the new layouts. The current validator stays as
-- _validate_sections_v5; the new _validate_sections checks a lead form's quotes, then hands every
-- section down the chain. Lead forms stored with one quote are rewritten with a list; the editor
-- and the site also read the old shape, so restored older versions keep their quote.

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
    when 'collection_grid' then array['list', 'carousel', 'cards']
    when 'logo_wall' then array['marquee', 'grid', 'captioned']
    when 'cta_banner' then array['poster', 'band', 'media', 'aside']
    when 'tabs' then array['vertical', 'horizontal']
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

alter function public._validate_sections(jsonb) rename to _validate_sections_v5;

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
  label text;
begin
  if jsonb_typeof(p_sections) = 'array' then
    for s in select * from jsonb_array_elements(p_sections) loop
      n := n + 1;
      d := s -> 'data';
      label := format('Section %s client quotes', n);
      if s ->> 'type' = 'lead_form' and jsonb_typeof(d) = 'object'
         and coalesce(jsonb_typeof(d -> 'testimonialIds'), 'null') <> 'null' then
        perform public._check_ids(d, 'testimonialIds', 0, 6, label);
        if exists (select 1 from jsonb_array_elements_text(d -> 'testimonialIds') e
                   where not exists (select 1 from public.testimonials t where t.id = e::uuid)) then
          raise exception '% list a quote that does not exist.', label using errcode = 'P0422';
        end if;
      end if;
    end loop;
  end if;
  perform public._validate_sections_v5(p_sections);
end;
$$;

-- Lead forms stored with one quote, rewritten with a list (only rows that hold one change).
create function public._upgrade_lead_forms(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p) <> 'array' then p else coalesce((
    select jsonb_agg(
      case
        when s ->> 'type' = 'lead_form' and jsonb_typeof(s -> 'data') = 'object'
             and (s -> 'data') ? 'testimonialId'
        then jsonb_set(s, '{data}', ((s -> 'data') - 'testimonialId') || jsonb_build_object(
          'testimonialIds',
          case
            when jsonb_typeof(s -> 'data' -> 'testimonialIds') = 'array' then s -> 'data' -> 'testimonialIds'
            when jsonb_typeof(s -> 'data' -> 'testimonialId') = 'string'
              then jsonb_build_array(s -> 'data' -> 'testimonialId')
            else '[]'::jsonb
          end))
        else s
      end order by ord)
    from jsonb_array_elements(p) with ordinality as e(s, ord)), '[]'::jsonb) end
$$;

update public.pages set sections = public._upgrade_lead_forms(sections)
  where sections::text like '%"testimonialId"%';
update public.services set sections = public._upgrade_lead_forms(sections)
  where sections::text like '%"testimonialId"%';
update public.industries set sections = public._upgrade_lead_forms(sections)
  where sections::text like '%"testimonialId"%';
update public.case_studies set sections = public._upgrade_lead_forms(sections)
  where sections::text like '%"testimonialId"%';
update public.section_templates set sections = public._upgrade_lead_forms(sections)
  where sections::text like '%"testimonialId"%';
update public.publish_queue
  set payload = jsonb_set(payload, '{sections}', public._upgrade_lead_forms(payload -> 'sections'))
  where jsonb_typeof(payload -> 'sections') = 'array' and (payload -> 'sections')::text like '%"testimonialId"%';

drop function public._upgrade_lead_forms(jsonb);

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._check_section_design(text, jsonb, int)',
    'public._validate_sections(jsonb)', 'public._validate_sections_v5(jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
