-- Videos in the media library: short MP4 or WebM clips (up to 25 MB) beside the images (up to
-- 10 MB). Both buckets take them. Every media field so far is an image, so _check_media now also
-- requires an image (a video can never become a share image, a logo, a block photo, a sitemap or
-- JSON-LD image); video fields use the new _check_video. The site settings' logo and share image,
-- checked inline before, now go through _check_media too. Versions of a video say "Video", not
-- "Image".

alter table public.media drop constraint media_mime_check, drop constraint media_bytes_check;
alter table public.media
  add constraint media_mime_check check (mime in ('image/jpeg', 'image/png', 'image/webp', 'image/avif',
                                                  'image/gif', 'video/mp4', 'video/webm')),
  add constraint media_bytes_check check (
    bytes between 1 and case when mime like 'video/%' then 26214400 else 10485760 end);

comment on table public.media is
  'Uploaded images and short videos (Storage bucket "media"). Alt text (a description) is required.';

update storage.buckets
   set file_size_limit = 26214400,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
                                  'video/mp4', 'video/webm']
 where id in ('media', 'media-archive');

-- An image in the library (not a video).
create or replace function public._check_media(doc jsonb, key text, required boolean, label text)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  kind text;
begin
  if jsonb_typeof(doc -> key) is null or jsonb_typeof(doc -> key) = 'null' then
    if required then
      raise exception '% is required.', label using errcode = 'P0422';
    end if;
    return;
  end if;
  if public._is_uuid(doc ->> key) then
    select split_part(m.mime, '/', 1) into kind from public.media m where m.id = (doc ->> key)::uuid;
  end if;
  if kind is null then
    raise exception '% is not in the media library.', label using errcode = 'P0422';
  end if;
  if kind <> 'image' then
    raise exception '% must be an image, not a video.', label using errcode = 'P0422';
  end if;
end;
$$;

-- A video in the library (not an image).
create or replace function public._check_video(doc jsonb, key text, required boolean, label text)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  kind text;
begin
  if jsonb_typeof(doc -> key) is null or jsonb_typeof(doc -> key) = 'null' then
    if required then
      raise exception '% is required.', label using errcode = 'P0422';
    end if;
    return;
  end if;
  if public._is_uuid(doc ->> key) then
    select split_part(m.mime, '/', 1) into kind from public.media m where m.id = (doc ->> key)::uuid;
  end if;
  if kind is null then
    raise exception '% is not in the media library.', label using errcode = 'P0422';
  end if;
  if kind <> 'video' then
    raise exception '% must be a video, not an image.', label using errcode = 'P0422';
  end if;
end;
$$;

alter function public._validate_payload(text, text, text, jsonb) rename to _validate_payload_v7;

create or replace function public._validate_payload(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  perform public._validate_payload_v7(p_type, p_key, p_action, p_payload);
  if p_type = 'site_settings' and p_action <> 'delete' and jsonb_typeof(p_payload) = 'object' then
    perform public._check_media(p_payload, 'logo_media_id', false, 'The logo');
    perform public._check_media(p_payload, 'og_image_media_id', false, 'The share image');
  end if;
end;
$$;

-- Versions of a video say so: "Video: …", "Video deleted: …", "Video restored: …".
create function public._label_video_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.entity_type = 'media' and new.label like 'Image%'
     and exists (select 1 from public.media m where m.id::text = new.entity_key and m.mime like 'video/%') then
    new.label := 'Video' || substr(new.label, 6);
  end if;
  return new;
end;
$$;

create trigger revisions_video_label
  before insert on public.revisions
  for each row execute function public._label_video_revision();

do $$
declare
  f text;
begin
  foreach f in array array[
    'public._check_media(jsonb, text, boolean, text)', 'public._check_video(jsonb, text, boolean, text)',
    'public._validate_payload(text, text, text, jsonb)', 'public._validate_payload_v7(text, text, text, jsonb)',
    'public._label_video_revision()'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
