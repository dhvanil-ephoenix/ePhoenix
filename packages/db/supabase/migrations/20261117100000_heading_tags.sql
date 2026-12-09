-- Heading tags and sizes chosen in the admin (packages/content/src/blocks.ts: headingStyleShape,
-- itemTagShape). Every section may carry
--   headingTag  h1–h6 | p        the HTML tag of its heading (null or absent: as designed)
--   headingSize display | large | medium | small   the heading's look only
--   itemTag     h2–h6 | p        the tag of its items' titles (never h1)
-- The existing validator stays as _validate_sections_v1; the new _validate_sections checks these
-- three options on every section, then hands the list to it, so every caller is covered.

create or replace function public._check_heading_style(p_data jsonb, p_n int)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if coalesce(jsonb_typeof(p_data -> 'headingTag'), 'null') <> 'null'
     and coalesce(p_data ->> 'headingTag', '') not in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p') then
    raise exception 'Section % heading tag must be h1 to h6 or a paragraph.', p_n using errcode = 'P0422';
  end if;
  if coalesce(jsonb_typeof(p_data -> 'headingSize'), 'null') <> 'null'
     and coalesce(p_data ->> 'headingSize', '') not in ('display', 'large', 'medium', 'small') then
    raise exception 'Section % heading size must be display, large, medium or small.', p_n using errcode = 'P0422';
  end if;
  if coalesce(jsonb_typeof(p_data -> 'itemTag'), 'null') <> 'null'
     and coalesce(p_data ->> 'itemTag', '') not in ('h2', 'h3', 'h4', 'h5', 'h6', 'p') then
    raise exception 'Section % item title tag must be h2 to h6 or a paragraph.', p_n using errcode = 'P0422';
  end if;
end;
$$;

alter function public._validate_sections(jsonb) rename to _validate_sections_v1;

create or replace function public._validate_sections(p_sections jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  s jsonb;
  n int := 0;
begin
  if jsonb_typeof(p_sections) = 'array' then
    for s in select * from jsonb_array_elements(p_sections) loop
      n := n + 1;
      if jsonb_typeof(s) = 'object' and jsonb_typeof(s -> 'data') = 'object' then
        perform public._check_heading_style(s -> 'data', n);
      end if;
    end loop;
  end if;
  perform public._validate_sections_v1(p_sections);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._validate_sections(jsonb)', 'public._validate_sections_v1(jsonb)',
    'public._check_heading_style(jsonb, int)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
