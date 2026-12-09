'use client';

import { createBrowserClient } from '@ephoenix/db/browser';
import { MEDIA_BUCKET } from '@ephoenix/db/queries';
import { createMediaUpload, registerMedia } from './actions';
import { kindOf, MEDIA_MIME, MEDIA_TYPES_TEXT, sizeLimit, type MediaKind } from './schema';

/** Pixel size of an image file, read in the browser before uploading. */
export async function readImageSize(file: File): Promise<{ width: number; height: number }> {
  if ('createImageBitmap' in window) {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Pixel size of a video file, from its metadata, read in the browser before uploading. */
export function readVideoSize(file: File): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    video.onloadedmetadata = () => {
      if (video.videoWidth && video.videoHeight) {
        resolve({ width: video.videoWidth, height: video.videoHeight });
      } else {
        reject(new Error('This file has no picture. Upload a video with an image track.'));
      }
    };
    video.onerror = () =>
      reject(new Error('This video could not be read. Try an MP4 (H.264) or WebM file.'));
    video.src = url;
  }).finally(() => {
    video.removeAttribute('src');
    URL.revokeObjectURL(url);
  });
}

/** Pixel size of an image or a video. */
export function readMediaSize(file: File): Promise<{ width: number; height: number }> {
  return kindOf(file.type) === 'video' ? readVideoSize(file) : readImageSize(file);
}

/**
 * Checks the file before any network call, with the same limits as the server; `accept` narrows
 * it to images or videos (a field that takes only one kind).
 */
export function checkFile(file: File, accept?: MediaKind): string | null {
  if (!Object.hasOwn(MEDIA_MIME, file.type)) return `Upload ${MEDIA_TYPES_TEXT}.`;
  if (accept && kindOf(file.type) !== accept) {
    return accept === 'video'
      ? 'Choose a video (MP4 or WebM) for this field.'
      : 'Choose an image (JPEG, PNG, WebP, AVIF or GIF) for this field.';
  }
  const limit = sizeLimit(file.type);
  return file.size > limit.bytes ? limit.message : null;
}

/**
 * Signed upload straight to Storage, then the library row. Returns the new
 * media id, or throws with a message for the editor.
 */
export async function uploadMedia(file: File, alt: string, accept?: MediaKind): Promise<string> {
  const problem = checkFile(file, accept);
  if (problem) throw new Error(problem);
  const { width, height } = await readMediaSize(file);

  const signed = await createMediaUpload({ mime: file.type, bytes: file.size });
  if (!signed.ok) throw new Error(signed.error);

  const { error } = await createBrowserClient()
    .storage.from(MEDIA_BUCKET)
    .uploadToSignedUrl(signed.data.path, signed.data.token, file, { contentType: file.type });
  if (error) throw new Error(`Upload failed: ${error.message}`);

  const saved = await registerMedia({
    path: signed.data.path,
    width,
    height,
    mime: file.type,
    bytes: file.size,
    alt
  });
  if (!saved.ok) throw new Error(saved.error);
  return saved.data;
}
