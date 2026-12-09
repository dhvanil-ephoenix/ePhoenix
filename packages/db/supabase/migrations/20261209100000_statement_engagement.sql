-- New section types, part 1 (packages/content/src/blocks.ts):
--   statement   one sentence shown very large, a phrase or figure in it in the accent colour
--   engagement  the ways a client can work with us, as cards; one may be recommended
--
-- The base section check refuses types it does not know, so this wrapper checks the new types
-- itself and passes every other section on to the previous one (kept as _validate_sections_v7),
-- as 20261203100000_section_design.sql did for tabs, accordion, comparison and jump-nav.

/** An optional button: null, or a label and a link. */
create or replace function public._check_button(doc jsonb, key text, label text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if coalesce(jsonb_typeof(doc -> key), 'null') = 'null' then
    return;
  end if;
  if jsonb_typeof(doc -> key) <> 'object' then
    raise exception '% must have a label and a link.', label using errcode = 'P0422';
  end if;
  perform public._check_text(doc -> key, 'label', 60, true, label || ' label');
  perform public._check_href(doc -> key, 'href', true, label || ' link');
end;
$$;

alter function public._validate_sections(jsonb) rename to _validate_sections_v7;

create or replace function public._validate_sections(p_sections jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  s      jsonb;
  d      jsonb;
  m      jsonb;
  p      jsonb;
  kind   text;
  n      int := 0;
  i      int;
  at     text;
  picked int;
  rest   jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_sections) is distinct from 'array' then
    perform public._validate_sections_v7(p_sections);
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
    if kind not in ('statement', 'engagement') then
      rest := rest || jsonb_build_array(s);
      continue;
    end if;
    if not public._is_uuid(s ->> 'id') or jsonb_typeof(d) is distinct from 'object'
       or (s ? 'hidden' and jsonb_typeof(s -> 'hidden') <> 'boolean') then
      raise exception 'Section % needs an id, hidden and data.', n using errcode = 'P0422';
    end if;
    perform public._check_section_design(kind, d, n);
    perform public._check_heading_style(d, n);
    perform public._check_text(d, 'eyebrow', 60, false, format('Section %s eyebrow', n));
    case kind
      when 'statement' then
        perform public._check_text(d, 'statement', 240, true, format('Section %s statement', n));
        perform public._check_text(d, 'highlight', 80, false, format('Section %s highlighted words', n));
        if coalesce(btrim(d ->> 'highlight'), '') <> ''
           and strpos(d ->> 'statement', btrim(d ->> 'highlight')) = 0 then
          raise exception 'Section % highlighted words must be a part of the statement.', n using errcode = 'P0422';
        end if;
        perform public._check_text(d, 'source', 120, false, format('Section %s source', n));
        perform public._check_button(d, 'link', format('Section %s link', n));
      when 'engagement' then
        perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
        perform public._check_text(d, 'intro', 400, false, format('Section %s intro', n));
        perform public._check_count(d, 'models', 2, 4, format('Section %s ways of working', n));
        i := 0;
        picked := 0;
        for m in select * from jsonb_array_elements(d -> 'models') loop
          i := i + 1;
          at := format('Section %s way of working %s', n, i);
          if jsonb_typeof(m) is distinct from 'object' then
            raise exception '% must be an object.', at using errcode = 'P0422';
          end if;
          perform public._check_text(m, 'name', 60, true, at || ' name');
          perform public._check_text(m, 'tagline', 120, false, at || ' tagline');
          perform public._check_text(m, 'bestFor', 160, false, at || ' best-for line');
          if coalesce(jsonb_typeof(m -> 'points'), 'null') <> 'null' then
            perform public._check_count(m, 'points', 0, 6, at || ' points');
            for p in select * from jsonb_array_elements(m -> 'points') loop
              if jsonb_typeof(p) is distinct from 'string' or btrim(p #>> '{}') = ''
                 or char_length(p #>> '{}') > 90 then
                raise exception '% points must be short lines (90 characters or fewer).', at using errcode = 'P0422';
              end if;
            end loop;
          end if;
          perform public._check_button(m, 'link', at || ' button');
          if coalesce(jsonb_typeof(m -> 'recommended'), 'null') not in ('null', 'boolean') then
            raise exception '% recommended must be on or off.', at using errcode = 'P0422';
          end if;
          if (m ->> 'recommended')::boolean is true then
            picked := picked + 1;
          end if;
        end loop;
        if picked > 1 then
          raise exception 'Section % can recommend only one way of working.', n using errcode = 'P0422';
        end if;
    end case;
  end loop;
  perform public._validate_sections_v7(rest);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._check_button(jsonb, text, text)',
    'public._validate_sections(jsonb)', 'public._validate_sections_v7(jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
