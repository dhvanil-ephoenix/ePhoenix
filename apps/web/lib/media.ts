import { createPublicClient } from '@ephoenix/db/public';
import { getMedia, getMediaMany, mediaUrl } from '@ephoenix/db/queries';
import { cacheLife, cacheTag } from 'next/cache';
import { z } from 'zod';

export const MEDIA_TAG = 'media';

export interface MediaImage {
  src: string;
  width: number;
  height: number;
  alt: string;
  /** The file's type: image/… or, for a video field, video/…. Set by the loaders. */
  mime?: string;
}

/** Whether a loaded media file is a video (a short clip), not an image. */
export const isVideo = (media: MediaImage | null | undefined): boolean =>
  !!media?.mime?.startsWith('video/');

/**
 * Whether an image is a logo rather than a photo: its alt text, which says what the image shows,
 * calls it one ("Acme logo"). A logo is shown whole and in its own colours, never cropped or
 * tinted like a face.
 */
export const isLogo = (media: MediaImage | null | undefined): boolean =>
  !!media && /\blogo\b/i.test(media.alt);

const uuid = z.uuid();

/**
 * A media row as an image source for next/image, or null when the id is missing, malformed or
 * unknown. Cached per id under the 'media' tag (alt text edits revalidate it).
 */
export async function loadMedia(id: string | null | undefined): Promise<MediaImage | null> {
  if (!id || !uuid.safeParse(id).success) return null;
  return loadMediaById(id);
}

async function loadMediaById(id: string): Promise<MediaImage | null> {
  'use cache';
  cacheTag(MEDIA_TAG, `${MEDIA_TAG}:${id}`);
  cacheLife('max');
  const media = await getMedia(createPublicClient(), id);
  if (!media) return null;
  return {
    src: mediaUrl(media.path),
    width: media.width,
    height: media.height,
    alt: media.alt,
    mime: media.mime
  };
}

/** Media looked up by id; a missing id simply has no entry. */
export type MediaLookup = Readonly<Record<string, MediaImage>>;

/**
 * Many media rows in one query (one round trip per page instead of one per image). Invalid ids are
 * dropped; the result is cached under the 'media' tag, keyed by the sorted id list.
 */
export async function loadMediaMany(
  ids: readonly (string | null | undefined)[]
): Promise<MediaLookup> {
  const valid = [
    ...new Set(ids.filter((id): id is string => !!id && uuid.safeParse(id).success))
  ].sort();
  if (!valid.length) return {};
  return loadMediaManyByIds(valid);
}

async function loadMediaManyByIds(ids: string[]): Promise<MediaLookup> {
  'use cache';
  cacheTag(MEDIA_TAG);
  cacheLife('max');
  const rows = await getMediaMany(createPublicClient(), ids);
  const out: Record<string, MediaImage> = {};
  for (const [id, media] of rows) {
    out[id] = {
      src: mediaUrl(media.path),
      width: media.width,
      height: media.height,
      alt: media.alt,
      mime: media.mime
    };
  }
  return out;
}
