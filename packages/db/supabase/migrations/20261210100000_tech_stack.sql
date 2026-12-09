-- New section types, part 2 (packages/content/src/blocks.ts):
--   tech_stack  the technologies we work with, in groups: each group a tab, its tools as chips
--
-- As in 20261209100000_statement_engagement.sql, this wrapper checks the new type itself and
-- passes every other section on to the previous one (kept as _validate_sections_v8).

alter function public._validate_sections(jsonb) rename to _validate_sections_v8;

create or replace function public._validate_sections(p_sections jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  s    jsonb;
  d    jsonb;
  g    jsonb;
  t    jsonb;
  n    int := 0;
  i    int;
  at   text;
  rest jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_sections) is distinct from 'array' then
    perform public._validate_sections_v8(p_sections);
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
    if s ->> 'type' is distinct from 'tech_stack' then
      rest := rest || jsonb_build_array(s);
      continue;
    end if;
    if not public._is_uuid(s ->> 'id') or jsonb_typeof(d) is distinct from 'object'
       or (s ? 'hidden' and jsonb_typeof(s -> 'hidden') <> 'boolean') then
      raise exception 'Section % needs an id, hidden and data.', n using errcode = 'P0422';
    end if;
    perform public._check_section_design('tech_stack', d, n);
    perform public._check_heading_style(d, n);
    perform public._check_text(d, 'eyebrow', 60, false, format('Section %s eyebrow', n));
    perform public._check_text(d, 'heading', 120, true, format('Section %s heading', n));
    perform public._check_text(d, 'intro', 400, false, format('Section %s intro', n));
    perform public._check_count(d, 'groups', 2, 8, format('Section %s groups', n));
    i := 0;
    for g in select * from jsonb_array_elements(d -> 'groups') loop
      i := i + 1;
      at := format('Section %s group %s', n, i);
      if jsonb_typeof(g) is distinct from 'object' then
        raise exception '% must be an object.', at using errcode = 'P0422';
      end if;
      perform public._check_text(g, 'name', 40, true, at || ' name');
      perform public._check_media(g, 'icon', false, at || ' icon');
      perform public._check_text(g, 'summary', 200, false, at || ' summary');
      perform public._check_count(g, 'tools', 1, 16, at || ' tools');
      for t in select * from jsonb_array_elements(g -> 'tools') loop
        if jsonb_typeof(t) is distinct from 'string' or btrim(t #>> '{}') = ''
           or char_length(t #>> '{}') > 40 then
          raise exception '% tools must be names of 40 characters or fewer.', at using errcode = 'P0422';
        end if;
      end loop;
    end loop;
  end loop;
  perform public._validate_sections_v8(rest);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['public._validate_sections(jsonb)', 'public._validate_sections_v8(jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
