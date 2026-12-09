-- Custom sections (packages/content/src/custom.ts): a section an editor builds from small
-- elements,
--   section › rows (a set layout of 1–4 columns) › columns › elements
-- with every choice from a fixed list that maps to the site's theme. These checks mirror the Zod
-- schema so a tampered payload can't store anything the site would not render. Rich text bodies
-- are checked by the app (like every other rich text field).
--
-- The validator chain: the new _validate_sections checks the custom sections itself and hands
-- the rest to _validate_sections_v2 (the heading-tag wrapper of 20261117100000), which still sees
-- every section's heading options.

-- ── Small checks ────────────────────────────────────────────────────────

-- A link target as hrefSchema allows it: a same-site path, or an https:// URL.
create or replace function public._is_href(v text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select v is not null and (
    (char_length(v) <= 200 and v ~ '^/(?!/)[a-z0-9/-]*$')
    or (char_length(v) <= 2000 and v ~ '^https://[^\s/@?#]+(/\S*)?$')
  );
$$;

-- Raises P0422 unless doc ->> key is one of `allowed` (or, when optional, absent or null).
create or replace function public._check_enum(doc jsonb, key text, allowed text[], required boolean, label text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  t text := jsonb_typeof(doc -> key);
begin
  if t is null or t = 'null' then
    if required then
      raise exception '% is required.', label using errcode = 'P0422';
    end if;
    return;
  end if;
  if t <> 'string' or not (doc ->> key = any (allowed)) then
    raise exception '% must be one of: %.', label, array_to_string(allowed, ', ') using errcode = 'P0422';
  end if;
end;
$$;

-- Raises P0422 unless doc ->> key is a link target (or, when optional, absent / null / '').
create or replace function public._check_href(doc jsonb, key text, required boolean, label text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  t text := jsonb_typeof(doc -> key);
begin
  if t is null or t = 'null' or (t = 'string' and doc ->> key = '' and not required) then
    if required then
      raise exception '% is required.', label using errcode = 'P0422';
    end if;
    return;
  end if;
  if t <> 'string' or not public._is_href(doc ->> key) then
    raise exception '% must be a site path or an https:// link.', label using errcode = 'P0422';
  end if;
end;
$$;

-- True for a video (YouTube, Vimeo) or embed (those, Google Maps, Calendly, Typeform) link, as
-- embedSource() in custom.ts allows them: https only, no user info, the host then a path.
create or replace function public._is_embed(url text, kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select url is not null and char_length(url) <= 1000 and url !~ '^https://[^/]*@' and (
    url ~ '^https://(www\.|m\.)?youtube\.com/(watch\?|embed/|shorts/)'
    or url ~ '^https://www\.youtube-nocookie\.com/embed/'
    or url ~ '^https://youtu\.be/[A-Za-z0-9_-]+'
    or url ~ '^https://(www\.)?vimeo\.com/[0-9]+'
    or url ~ '^https://player\.vimeo\.com/video/[0-9]+'
    or (kind = 'embed' and (
      url ~ '^https://(www|maps)\.google\.com/maps/embed'
      or url ~ '^https://calendly\.com/.'
      or url ~ '^https://([a-z0-9-]+\.)?typeform\.com/to/'
    ))
  );
$$;

-- ── One custom section ──────────────────────────────────────────────────

create or replace function public._validate_custom_section(d jsonb, n int)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  st      jsonb := d -> 'style';
  r       jsonb;
  c       jsonb;
  e       jsonb;
  item    jsonb;
  kind    text;
  label   text;
  total   int := 0;
  ids     text[] := '{}';
  wanted  int;
  layouts constant jsonb := '{"1": 1, "1-1": 2, "2-1": 2, "1-2": 2, "1-1-1": 3, "1-2-1": 3, "1-1-1-1": 4}';
  tags    constant text[] := array['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p'];
begin
  perform public._check_text(d, 'name', 80, false, format('Section %s name', n));
  if jsonb_typeof(st) is distinct from 'object' then
    raise exception 'Section % needs its look (background, spacing, width).', n using errcode = 'P0422';
  end if;
  perform public._check_enum(st, 'background', array['ground', 'sheet', 'sheet_alt', 'navy', 'photo'], true, format('Section %s background', n));
  perform public._check_enum(st, 'spacing', array['tight', 'normal', 'loose'], true, format('Section %s spacing', n));
  perform public._check_enum(st, 'width', array['narrow', 'normal', 'wide', 'full'], true, format('Section %s width', n));
  perform public._check_enum(st, 'align', array['start', 'center'], true, format('Section %s alignment', n));
  perform public._check_media(st, 'photo', st ->> 'background' = 'photo', format('Section %s background photo', n));

  if jsonb_typeof(d -> 'rows') is distinct from 'array' or jsonb_array_length(d -> 'rows') > 12 then
    raise exception 'Section % holds 0 to 12 rows.', n using errcode = 'P0422';
  end if;

  for r in select * from jsonb_array_elements(d -> 'rows') loop
    if jsonb_typeof(r) is distinct from 'object' or not public._is_uuid(r ->> 'id') then
      raise exception 'Section % has a row without an id.', n using errcode = 'P0422';
    end if;
    ids := ids || (r ->> 'id');
    wanted := (layouts ->> coalesce(r ->> 'layout', ''))::int;
    if wanted is null then
      raise exception 'Section % has a row with an unknown layout.', n using errcode = 'P0422';
    end if;
    if jsonb_typeof(r -> 'columns') is distinct from 'array' or jsonb_array_length(r -> 'columns') <> wanted then
      raise exception 'Section % has a row whose columns do not match its layout.', n using errcode = 'P0422';
    end if;
    perform public._check_enum(r, 'gap', array['tight', 'normal', 'loose'], true, format('Section %s row spacing', n));
    perform public._check_enum(r, 'valign', array['start', 'center', 'end'], true, format('Section %s row alignment', n));
    perform public._check_enum(r, 'phoneOrder', array['normal', 'reverse'], true, format('Section %s row order', n));

    for c in select * from jsonb_array_elements(r -> 'columns') loop
      if jsonb_typeof(c) is distinct from 'object' or not public._is_uuid(c ->> 'id')
         or jsonb_typeof(c -> 'elements') is distinct from 'array' then
        raise exception 'Section % has a column without an id or elements.', n using errcode = 'P0422';
      end if;
      if jsonb_array_length(c -> 'elements') > 20 then
        raise exception 'Section % has a column of more than 20 elements.', n using errcode = 'P0422';
      end if;
      ids := ids || (c ->> 'id');
      total := total + jsonb_array_length(c -> 'elements');

      for e in select * from jsonb_array_elements(c -> 'elements') loop
        if jsonb_typeof(e) is distinct from 'object' or not public._is_uuid(e ->> 'id') then
          raise exception 'Section % has an element without an id.', n using errcode = 'P0422';
        end if;
        ids := ids || (e ->> 'id');
        kind := e ->> 'type';
        label := format('Section %s %s', n, coalesce(kind, 'element'));
        perform public._check_enum(e, 'align', array['start', 'center', 'end'], false, label || ' alignment');
        perform public._check_enum(e, 'hideOn', array['phone', 'desktop'], false, label || ' visibility');
        perform public._check_enum(e, 'motion', array['none', 'fade', 'rise', 'slide', 'reveal'], false, label || ' entrance');

        case kind
          when 'heading' then
            perform public._check_text(e, 'text', 160, true, label);
            perform public._check_enum(e, 'tag', tags, true, label || ' tag');
            perform public._check_enum(e, 'size', array['display', 'large', 'medium', 'small'], false, label || ' size');
            perform public._check_enum(e, 'colour', array['ink', 'blue', 'deep', 'muted'], false, label || ' colour');
          when 'eyebrow' then
            perform public._check_text(e, 'text', 60, true, label);
          when 'text' then
            if jsonb_typeof(e -> 'body') is distinct from 'object' then
              raise exception '% needs its text.', label using errcode = 'P0422';
            end if;
          when 'image' then
            perform public._check_media(e, 'image', true, label);
            perform public._check_enum(e, 'cut', array['a', 'b', 'c', 'd', 'none'], true, label || ' cut');
            perform public._check_enum(e, 'ratio', array['auto', '1:1', '4:3', '16:9', '3:4'], true, label || ' shape');
            if jsonb_typeof(e -> 'tint') is distinct from 'boolean' then
              raise exception '% tint must be on or off.', label using errcode = 'P0422';
            end if;
            perform public._check_text(e, 'caption', 160, false, label || ' caption');
            perform public._check_href(e, 'href', false, label || ' link');
          when 'button' then
            perform public._check_text(e, 'label', 40, true, label || ' label');
            perform public._check_href(e, 'href', true, label || ' link');
            perform public._check_enum(e, 'variant', array['solid', 'outline', 'live'], true, label || ' style');
          when 'list' then
            perform public._check_count(e, 'items', 1, 20, label || ' items');
            if exists (select 1 from jsonb_array_elements(e -> 'items') i
                        where jsonb_typeof(i) <> 'string' or char_length(btrim(i #>> '{}')) not between 1 and 200) then
              raise exception '% items must be 1 to 200 characters.', label using errcode = 'P0422';
            end if;
            perform public._check_enum(e, 'style', array['bullet', 'check', 'number'], true, label || ' style');
          when 'stat' then
            perform public._check_text(e, 'value', 24, true, label || ' value');
            perform public._check_text(e, 'label', 80, true, label || ' label');
          when 'quote' then
            perform public._check_text(e, 'text', 400, true, label);
            perform public._check_text(e, 'cite', 120, false, label || ' citation');
          when 'video', 'embed' then
            if jsonb_typeof(e -> 'url') is distinct from 'string' or not public._is_embed(e ->> 'url', kind) then
              raise exception '% link is not an allowed provider.', label using errcode = 'P0422';
            end if;
            perform public._check_text(e, 'title', 120, true, label || ' title');
            if kind = 'embed' then
              perform public._check_enum(e, 'height', array['short', 'medium', 'tall'], true, label || ' height');
            end if;
          when 'arrow' then
            perform public._check_enum(e, 'direction', array['down', 'right'], true, label || ' direction');
            perform public._check_enum(e, 'length', array['short', 'medium', 'long'], true, label || ' length');
          when 'divider' then
            null;
          when 'spacer' then
            perform public._check_enum(e, 'size', array['s', 'm', 'l', 'xl'], true, label || ' size');
          when 'cards' then
            if coalesce(e ->> 'columns', '') not in ('2', '3', '4') then
              raise exception '% need 2, 3 or 4 columns.', label using errcode = 'P0422';
            end if;
            perform public._check_enum(e, 'titleTag', array['h2', 'h3', 'h4', 'h5', 'h6', 'p'], false, label || ' title tag');
            perform public._check_count(e, 'items', 1, 12, label);
            for item in select * from jsonb_array_elements(e -> 'items') loop
              if jsonb_typeof(item) is distinct from 'object' then
                raise exception '% has a card that is not a card.', label using errcode = 'P0422';
              end if;
              perform public._check_text(item, 'title', 80, true, label || ' card title');
              perform public._check_text(item, 'text', 300, false, label || ' card text');
              perform public._check_media(item, 'image', false, label || ' card image');
              perform public._check_href(item, 'href', false, label || ' card link');
            end loop;
          else
            raise exception 'Section % has an unknown element "%".', n, coalesce(kind, '') using errcode = 'P0422';
        end case;
      end loop;
    end loop;
  end loop;

  if total > 120 then
    raise exception 'Section % holds more than 120 elements.', n using errcode = 'P0422';
  end if;
  if (select count(distinct x) from unnest(ids) x) <> cardinality(ids) then
    raise exception 'Section % has two parts with the same id.', n using errcode = 'P0422';
  end if;
end;
$$;

-- ── The validator chain ─────────────────────────────────────────────────

alter function public._validate_sections(jsonb) rename to _validate_sections_v2;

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
    if s ->> 'type' = 'custom' then
      if not public._is_uuid(s ->> 'id') or jsonb_typeof(s -> 'data') is distinct from 'object'
         or (s ? 'hidden' and jsonb_typeof(s -> 'hidden') <> 'boolean') then
        raise exception 'Section % needs an id, hidden and data.', n using errcode = 'P0422';
      end if;
      perform public._validate_custom_section(s -> 'data', n);
    else
      rest := rest || jsonb_build_array(s);
    end if;
  end loop;
  perform public._validate_sections_v2(rest);
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._validate_sections(jsonb)', 'public._validate_sections_v2(jsonb)',
    'public._validate_custom_section(jsonb, int)', 'public._is_href(text)',
    'public._check_enum(jsonb, text, text[], boolean, text)',
    'public._check_href(jsonb, text, boolean, text)', 'public._is_embed(text, text)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
