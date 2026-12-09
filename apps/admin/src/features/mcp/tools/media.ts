import 'server-only';
import { randomUUID } from 'node:crypto';
import { MEDIA_BUCKET, mediaUrl } from '@ephoenix/db/queries';
import { z } from 'zod';
import { moveMediaFile } from '@/features/history/core';
import { altSchema, mediaPath, registerSchema } from '@/features/media/schema';
import { likePattern } from '@/lib/page-params';
import { pastEnd } from '@/lib/page-range';
import { fetchImage } from '../fetch-image';
import { defineTool, ToolError, type McpTool } from '../tool';

/*
 * The media library for AI agents: find images and short videos, upload an image from a public
 * https URL (videos are uploaded in the admin), change alt text, delete (to the archive, so it can
 * be restored) and restore. Deleted files are never listed or offered for use.
 */

const changesetId = z
  .uuid()
  .optional()
  .describe('The open changeset this change belongs to (from begin_changeset).');

const COLUMNS = 'id, path, alt, width, height, mime, bytes, created_at, deleted_at';

interface MediaRow {
  id: string;
  path: string;
  alt: string;
  width: number;
  height: number;
  mime: string;
  bytes: number;
  created_at: string;
  deleted_at: string | null;
}

/** What the model sees of a file: its kind and public URL instead of the storage path. */
function present({ path, deleted_at, ...row }: MediaRow) {
  return {
    ...row,
    kind: row.mime.startsWith('video/') ? 'video' : 'image',
    url: deleted_at ? null : mediaUrl(path),
    deleted: deleted_at !== null
  };
}

const cs = (id: string | undefined) => (id ? { p_changeset_id: id } : {});

export const listMediaTool = defineTool({
  name: 'list_media',
  title: 'List images and videos',
  description:
    'Images and short videos in the media library, newest first, with id, kind (image or video), alt text, ' +
    'size and public URL. `search` matches the alt text; `kind` lists only images or only videos. Use one by ' +
    'putting its id in a media field: a media field takes images unless describe_block / describe_kind gives it ' +
    '`accept: "video"`. Page with limit and offset; next_offset is null on the last page.',
  input: z.object({
    search: z.string().trim().max(100).optional(),
    kind: z.enum(['image', 'video']).optional().describe('Only images, or only videos.'),
    limit: z.number().int().min(1).max(100).default(25),
    offset: z.number().int().min(0).max(100_000).default(0)
  }),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run({ search, kind, limit, offset }, agent) {
    let query = agent.db
      .from('media')
      .select(COLUMNS, { count: 'exact' })
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .order('id')
      .range(offset, offset + limit - 1);
    if (search) query = query.ilike('alt', likePattern(search));
    if (kind) query = query.like('mime', `${kind}/%`);
    const { data, error, count } = await query;
    const past = pastEnd(error);
    if (error && !past) throw error;
    const rows = past ? [] : (data ?? []);
    const total = past ? past.total : (count ?? rows.length);
    const next = offset + rows.length;
    return {
      summary: `${rows.length} of ${total} ${kind ?? 'file'}${total === 1 ? '' : 's'}.`,
      data: {
        total,
        offset,
        next_offset: rows.length > 0 && next < total ? next : null,
        images: rows.map(present)
      }
    };
  }
});

export const getMediaTool = defineTool({
  name: 'get_media',
  title: 'Get an image',
  description:
    'One image: alt text, size, type, public URL, whether it is deleted, and every place it is used.',
  input: z.object({ id: z.uuid() }),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run({ id }, agent) {
    const [{ data, error }, usage] = await Promise.all([
      agent.db.from('media').select(COLUMNS).eq('id', id).maybeSingle(),
      agent.db.rpc('media_usage', { p_media_id: id })
    ]);
    if (error) throw error;
    if (!data) throw new ToolError('not_found', 'That image does not exist.');
    if (usage.error) throw usage.error;
    return {
      summary: `"${data.alt}" (${data.width}×${data.height}), used in ${usage.data.length} place${usage.data.length === 1 ? '' : 's'}${data.deleted_at ? '; deleted' : ''}.`,
      data: { ...present(data), used_in: usage.data }
    };
  }
});

export const uploadMediaFromUrlTool = defineTool({
  name: 'upload_media_from_url',
  title: 'Upload an image from a URL',
  description:
    'Downloads an image from a public https URL (JPEG, PNG, WebP, AVIF or GIF, up to 10 MB) and adds it to the ' +
    'media library with the alt text you give (describe what the image shows). Returns its id, to put in a ' +
    'media field. Only use images the user has the right to publish. Images only: videos are uploaded by a ' +
    'person in the admin.',
  input: z.object({
    url: z.url().max(2000),
    alt: z.string().max(300).describe('What the image shows, for screen readers and search.'),
    changeset_id: changesetId
  }),
  capability: 'draft',
  annotations: { openWorldHint: true },
  async run({ url, alt, changeset_id }, agent) {
    const checkedAlt = altSchema.safeParse(alt);
    if (!checkedAlt.success) {
      throw new ToolError('invalid', checkedAlt.error.issues[0]?.message ?? 'Invalid alt text.');
    }
    const image = await fetchImage(url);
    const path = mediaPath(image.mime, randomUUID());
    const record = registerSchema.safeParse({
      path,
      width: image.width,
      height: image.height,
      mime: image.mime,
      bytes: image.bytes.byteLength,
      alt: checkedAlt.data
    });
    if (!record.success) {
      throw new ToolError('invalid', record.error.issues[0]?.message ?? 'The image is not valid.');
    }

    const bucket = agent.db.storage.from(MEDIA_BUCKET);
    const uploaded = await bucket.upload(path, image.bytes, {
      contentType: image.mime,
      upsert: false
    });
    if (uploaded.error) {
      throw new ToolError('error', `The image could not be stored: ${uploaded.error.message}`);
    }
    const { data: id, error } = await agent.db.rpc('register_media', {
      p_path: path,
      p_width: record.data.width,
      p_height: record.data.height,
      p_mime: record.data.mime,
      p_bytes: record.data.bytes,
      p_alt: record.data.alt,
      ...cs(changeset_id)
    });
    if (error) {
      // Don't leave an orphaned file behind.
      const removed = await bucket.remove([path]);
      if (removed.error) console.error('[mcp] could not remove an unregistered upload', path);
      throw error;
    }
    return {
      summary: `Uploaded "${record.data.alt}" (${image.width}×${image.height}) as image ${id}.`,
      data: {
        id,
        url: mediaUrl(path),
        alt: record.data.alt,
        width: image.width,
        height: image.height,
        mime: image.mime,
        bytes: image.bytes.byteLength
      }
    };
  }
});

export const updateMediaAltTool = defineTool({
  name: 'update_media_alt',
  title: 'Change alt text',
  description:
    "Sets an image's alt text (what it shows, for screen readers and search). Versioned.",
  input: z.object({ id: z.uuid(), alt: z.string().max(300), changeset_id: changesetId }),
  capability: 'draft',
  annotations: { idempotentHint: true },
  async run({ id, alt, changeset_id }, agent) {
    const checked = altSchema.safeParse(alt);
    if (!checked.success) {
      throw new ToolError('invalid', checked.error.issues[0]?.message ?? 'Invalid alt text.');
    }
    const { error } = await agent.db.rpc('update_media_alt', {
      p_media_id: id,
      p_alt: checked.data,
      ...cs(changeset_id)
    });
    if (error) throw error;
    return { summary: 'Alt text saved.', data: { id, alt: checked.data } };
  }
});

export const deleteMediaTool = defineTool({
  name: 'delete_media',
  title: 'Delete an image',
  description:
    'Deletes an image nothing uses (refused while it is in use: see media_usage). It leaves the library and ' +
    'the site, and can be brought back with restore_media.',
  input: z.object({ id: z.uuid(), changeset_id: changesetId }),
  capability: 'delete',
  annotations: { destructiveHint: true },
  async run({ id, changeset_id }, agent) {
    const { data: path, error } = await agent.db.rpc('delete_media', {
      p_media_id: id,
      ...cs(changeset_id)
    });
    if (error) throw error;
    await moveMediaFile(agent.db, path, 'archive');
    return { summary: 'Image deleted; restore_media brings it back.', data: { id, deleted: true } };
  }
});

export const restoreMediaTool = defineTool({
  name: 'restore_media',
  title: 'Restore an image',
  description: 'Brings back a deleted image (its file and its record), so it can be used again.',
  input: z.object({ id: z.uuid(), changeset_id: changesetId }),
  capability: 'delete',
  async run({ id, changeset_id }, agent) {
    const { data: path, error } = await agent.db.rpc('restore_media', {
      p_media_id: id,
      ...cs(changeset_id)
    });
    if (error) throw error;
    await moveMediaFile(agent.db, path, 'library');
    return { summary: 'Image restored.', data: { id, deleted: false, url: mediaUrl(path) } };
  }
});

export const mediaUsageTool = defineTool({
  name: 'media_usage',
  title: 'Where an image is used',
  description: 'Every page, item or setting that uses an image. An image in use cannot be deleted.',
  input: z.object({ id: z.uuid() }),
  capability: null,
  annotations: { readOnlyHint: true, idempotentHint: true },
  async run({ id }, agent) {
    const { data, error } = await agent.db.rpc('media_usage', { p_media_id: id });
    if (error) throw error;
    return {
      summary: data.length
        ? `Used in ${data.length} place${data.length === 1 ? '' : 's'}.`
        : 'Not used anywhere; it can be deleted.',
      data: { id, used_in: data }
    };
  }
});

export const mediaTools: McpTool[] = [
  listMediaTool,
  getMediaTool,
  uploadMediaFromUrlTool,
  updateMediaAltTool,
  deleteMediaTool,
  restoreMediaTool,
  mediaUsageTool
];
