import { z } from 'zod';

/** Image types the media bucket accepts (it repeats this list itself). */
export const IMAGE_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif'
} as const;

/** Video types: short muted clips for cards (MP4 plays everywhere; WebM is smaller). */
export const VIDEO_MIME = {
  'video/mp4': 'mp4',
  'video/webm': 'webm'
} as const;

export const MEDIA_MIME = { ...IMAGE_MIME, ...VIDEO_MIME } as const;

export type ImageMime = keyof typeof IMAGE_MIME;
export type MediaMime = keyof typeof MEDIA_MIME;
/** What a media field takes. */
export type MediaKind = 'image' | 'video';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export const kindOf = (mime: string): MediaKind => (mime.startsWith('video/') ? 'video' : 'image');

/** The size limit for a file of this type, and the message when it is over. */
export function sizeLimit(mime: string): { bytes: number; message: string } {
  const video = kindOf(mime) === 'video';
  const bytes = video ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  return {
    bytes,
    message: `${video ? 'Videos' : 'Images'} must be ${bytes / 1024 / 1024} MB or smaller.`
  };
}

export const MEDIA_TYPES_TEXT =
  'a JPEG, PNG, WebP, AVIF or GIF image (up to 10 MB), or an MP4 or WebM video (up to 25 MB)';

export const mimeSchema = z.enum(Object.keys(MEDIA_MIME) as [MediaMime, ...MediaMime[]], {
  error: `Upload ${MEDIA_TYPES_TEXT}.`
});

export const altSchema = z
  .string()
  .trim()
  .min(1, 'Describe the image or video (alt text) so it works for screen readers and search.')
  .max(300, 'Alt text must be 300 characters or fewer');

const fileShape = { mime: mimeSchema, bytes: z.number().int().min(1) };

const withinLimit = (file: { mime: string; bytes: number }, ctx: z.core.$RefinementCtx) => {
  const limit = sizeLimit(file.mime);
  if (file.bytes > limit.bytes)
    ctx.addIssue({ code: 'custom', path: ['bytes'], message: limit.message });
};

export const uploadRequestSchema = z.object(fileShape).superRefine(withinLimit);

/** Storage paths the server mints: yyyy/mm/<uuid>.<ext>. */
export const MEDIA_PATH = /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp|avif|gif|mp4|webm)$/;

export const registerSchema = z
  .object({
    ...fileShape,
    path: z.string().regex(MEDIA_PATH, 'Unexpected upload path.'),
    width: z.number().int().min(1).max(20000),
    height: z.number().int().min(1).max(20000),
    alt: altSchema
  })
  .superRefine(withinLimit);
export type RegisterInput = z.infer<typeof registerSchema>;

/** yyyy/mm/<uuid>.<ext>: random, so media paths can't be guessed or enumerated. */
export function mediaPath(mime: MediaMime, uuid: string, now = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${yyyy}/${mm}/${uuid}.${MEDIA_MIME[mime]}`;
}
