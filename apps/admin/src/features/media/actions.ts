'use server';

import { randomUUID } from 'node:crypto';
import { MEDIA_BUCKET, mediaUrl } from '@ephoenix/db/queries';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ActionError, runAction, type ActionResult } from '@/lib/action-result';
import { moveMediaFile } from '@/features/history/core';
import { requireAdmin } from '@/lib/auth';
import { likePattern } from '@/lib/page-params';
import { pastEnd } from '@/lib/page-range';
import { altSchema, mediaPath, registerSchema, uploadRequestSchema } from './schema';

const idSchema = z.uuid();

export interface MediaItem {
  id: string;
  url: string;
  alt: string;
  width: number;
  height: number;
  mime: string;
  bytes: number;
  created_at: string;
}

function mediaId(value: unknown) {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new ActionError('That image no longer exists.');
  return parsed.data;
}

/**
 * Step 1 of an upload: a signed, single-use upload URL for a server-chosen
 * path. The browser sends the file straight to Storage with it.
 */
export async function createMediaUpload(input: {
  mime: string;
  bytes: number;
}): Promise<ActionResult<{ path: string; token: string }>> {
  return runAction(async () => {
    const parsed = uploadRequestSchema.safeParse(input);
    if (!parsed.success) throw new ActionError(parsed.error.issues[0]?.message ?? 'Invalid file.');
    const { supabase } = await requireAdmin();
    const path = mediaPath(parsed.data.mime, randomUUID());
    const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUploadUrl(path);
    if (error) throw new ActionError(`Could not start the upload: ${error.message}`);
    return { path: data.path, token: data.token };
  });
}

/** Step 2: records the uploaded file in the library (alt text required). */
export async function registerMedia(input: unknown): Promise<ActionResult<string>> {
  return runAction(async () => {
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) throw new ActionError(parsed.error.issues[0]?.message ?? 'Invalid image.');
    const { path, width, height, mime, bytes, alt } = parsed.data;
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase.rpc('register_media', {
      p_path: path,
      p_width: width,
      p_height: height,
      p_mime: mime,
      p_bytes: bytes,
      p_alt: alt
    });
    if (error) {
      // Don't leave an orphaned file behind.
      await supabase.storage.from(MEDIA_BUCKET).remove([path]);
      throw error;
    }
    revalidatePath('/dashboard/media');
    return data;
  });
}

export async function updateMediaAlt(id: string, alt: string): Promise<ActionResult> {
  return runAction(async () => {
    const parsedAlt = altSchema.safeParse(alt);
    if (!parsedAlt.success)
      throw new ActionError(parsedAlt.error.issues[0]?.message ?? 'Invalid alt text.');
    const { supabase } = await requireAdmin();
    const { error } = await supabase.rpc('update_media_alt', {
      p_media_id: mediaId(id),
      p_alt: parsedAlt.data
    });
    if (error) throw error;
    revalidatePath('/dashboard/media');
    return undefined;
  });
}

export async function getMediaUsage(id: string): Promise<ActionResult<string[]>> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase.rpc('media_usage', { p_media_id: mediaId(id) });
    if (error) throw error;
    return data.map((row) => row.label);
  });
}

/**
 * Deletes an unused image so it can be restored: the row is marked deleted, then its file moves to
 * the private archive bucket. Refused while the image is in use.
 */
export async function deleteMedia(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    const { data: path, error } = await supabase.rpc('delete_media', { p_media_id: mediaId(id) });
    if (error) throw error;
    revalidatePath('/dashboard/media');
    await moveMediaFile(supabase, path, 'archive');
    return undefined;
  });
}

/** Undoes a delete: the row comes back, then its file moves back from the archive. */
export async function restoreMedia(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    const { data: path, error } = await supabase.rpc('restore_media', { p_media_id: mediaId(id) });
    if (error) throw error;
    revalidatePath('/dashboard', 'layout');
    await moveMediaFile(supabase, path, 'library');
    return undefined;
  });
}

const listSchema = z.object({
  page: z.number().int().min(1).max(10000).default(1),
  q: z.string().trim().max(100).default(''),
  /** Only images or only videos (a picker for a field that takes one kind). */
  kind: z.enum(['image', 'video']).optional()
});

const PAGE_SIZE = 24;

/** One page of the library, newest first, filtered by alt text in SQL. */
export async function listMedia(input: {
  page?: number;
  q?: string;
  kind?: 'image' | 'video';
}): Promise<ActionResult<{ items: MediaItem[]; total: number; pageSize: number }>> {
  return runAction(async () => {
    const { page, q, kind } = listSchema.parse(input);
    const { supabase } = await requireAdmin();
    let query = supabase
      .from('media')
      .select('id, path, alt, width, height, mime, bytes, created_at', { count: 'exact' })
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .order('id')
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (q) query = query.ilike('alt', likePattern(q));
    if (kind) query = query.like('mime', `${kind}/%`);
    const { data, error, count } = await query;
    const past = pastEnd(error);
    if (error && !past) throw error;
    return {
      items: (past ? [] : (data ?? [])).map(({ path, ...rest }) => ({
        ...rest,
        url: mediaUrl(path)
      })),
      total: past ? past.total : (count ?? 0),
      pageSize: PAGE_SIZE
    };
  });
}

/** One item for showing a picked image. */
export async function getMediaItem(id: string): Promise<ActionResult<MediaItem | null>> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('media')
      .select('id, path, alt, width, height, mime, bytes, created_at')
      .eq('id', mediaId(id))
      .is('deleted_at', null)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const { path, ...rest } = data;
    return { ...rest, url: mediaUrl(path) };
  });
}
