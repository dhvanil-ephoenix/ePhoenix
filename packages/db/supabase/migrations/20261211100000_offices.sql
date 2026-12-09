-- New section types, part 3 (packages/content/src/blocks.ts):
--   offices  a dotted world map with a pin per office, and a card per office
--
-- As in 20261209100000_statement_engagement.sql, this wrapper checks the new type itself and
-- passes every other section on to the previous one (kept as _validate_sections_v9).

alter function public._validate_sections(jsonb) rename to _validate_sections_v9;

create or replace function public._validate_sections(p_sections jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  s    jsonb;
  d    jsonb;
  o    jsonb;
  n    int := 0;
  i    int;
  at   text;
  rest jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_sections) is distinct from 'array' then
    perform public._validate_sections_v9(p_sections);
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
    d := s -> 'data';
    if s ->> 'type' is distinct from 'offices' then
      rest := rest || jsonb_build_array(s);
      continue;
    end if;
    if not public._is_uuid(s ->> 'id') or jsonb_typeof(d) is distinct from 'object'
       or (s ? 'hidden' and jsonb_typeof(s -> 'hidden') <> 'boolean') then
      raise exception 'Section % needs an id, hidden and data.', n using errcode = 'P0422';
    end if;
    perform public._check_section_design('offices', d, n);
    perform public._check_heading_style(d, n);
    perform public._check_text(d, 'eyebrow', 60, false, format('Section %s eyebrow', n));
    perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
    perform public._check_text(d, 'intro', 400, false, format('Section %s intro', n));
    perform public._check_count(d, 'offices', 1, 24, format('Section %s offices', n));
    i := 0;
    for o in select * from jsonb_array_elements(d -> 'offices') loop
      i := i + 1;
      at := format('Section %s office %s', n, i);
      if jsonb_typeof(o) is distinct from 'object' then
        raise exception '% must be an object.', at using errcode = 'P0422';
      end if;
      perform public._check_text(o, 'city', 60, true, at || ' city');
      perform public._check_text(o, 'country', 60, true, at || ' country');
      perform public._check_enum(o, 'kind', array['hq', 'delivery', 'office', 'partner'], false, at || ' kind');
      perform public._check_text(o, 'address', 300, false, at || ' address');
      perform public._check_text(o, 'phone', 30, false, at || ' phone');
      if coalesce(btrim(o ->> 'phone'), '') <> '' and (o ->> 'phone') !~ '^\+?[0-9 ()-]{6,20}$' then
        raise exception '% phone must be a phone number.', at using errcode = 'P0422';
      end if;
      perform public._check_text(o, 'email', 254, false, at || ' email');
      if coalesce(btrim(o ->> 'email'), '') <> '' and (o ->> 'email') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
        raise exception '% email must be an email address.', at using errcode = 'P0422';
      end if;
      if coalesce(jsonb_typeof(o -> 'lat'), 'null') not in ('null', 'number')
         or coalesce(jsonb_typeof(o -> 'lng'), 'null') not in ('null', 'number') then
        raise exception '% position must be two numbers.', at using errcode = 'P0422';
      end if;
      if (coalesce(jsonb_typeof(o -> 'lat'), 'null') = 'null') <> (coalesce(jsonb_typeof(o -> 'lng'), 'null') = 'null') then
        raise exception '% needs both latitude and longitude, or neither.', at using errcode = 'P0422';
      end if;
      if jsonb_typeof(o -> 'lat') = 'number'
         and ((o ->> 'lat')::numeric not between -90 and 90 or (o ->> 'lng')::numeric not between -180 and 180) then
        raise exception '% position is off the map (latitude -90 to 90, longitude -180 to 180).', at using errcode = 'P0422';
      end if;
    end loop;
  end loop;
  perform public._validate_sections_v9(rest);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['public._validate_sections(jsonb)', 'public._validate_sections_v9(jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
