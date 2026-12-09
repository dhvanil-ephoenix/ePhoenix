import 'server-only';
import type { Database } from '@ephoenix/db';
import { MEDIA_BUCKET } from '@ephoenix/db/queries';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { ActionError } from '@/lib/action-result';
import type { VersionEvent } from './labels';

/**
 * Versions and changesets over the versioning RPCs (list_versions, restore_version,
 * revert_changeset, …). Every function takes the caller's client first, so the admin's server
 * actions and the MCP tools share it; the caller checks who is asking (requireAdmin or the
 * agent's token). Inputs are validated here, database errors are thrown as they come.
 *
 * Media files follow their rows: when a restore or a revert deletes or restores an image, the file
 * is moved between the public "media" bucket and the private "media-archive" one.
 */

export type Client = SupabaseClient<Database>;

export const MEDIA_ARCHIVE_BUCKET = 'media-archive';

export const RESTORE_MODES = ['draft', 'publish'] as const;
export type RestoreMode = (typeof RESTORE_MODES)[number];

export interface VersionRow {
  id: string;
  seq: number;
  event: VersionEvent;
  action: string;
  label: string | null;
  via: string;
  created_at: string;
  created_by: string | null;
  created_by_name: string | null;
  client_id: string | null;
  changeset_id: string | null;
  restored_from: string | null;
}

export interface Version extends VersionRow {
  entity_type: string;
  entity_key: string;
  payload: unknown;
}

export interface ChangesetRow {
  id: string;
  title: string;
  status: 'open' | 'closed' | 'reverted';
  via: string;
  created_by: string | null;
  created_by_name: string | null;
  client_id: string | null;
  reverts: string | null;
  reverted_by: string | null;
  created_at: string;
  closed_at: string | null;
  changes: number;
  items: number;
}

export interface ChangesetItem {
  entity_type: string;
  entity_key: string;
  label: string | null;
  events: VersionEvent[];
  first_seq: number;
  last_seq: number;
  /** Null when the item did not exist before the changeset. */
  before_revision_id: string | null;
  after_revision_id: string;
}

export interface Changeset extends Omit<ChangesetRow, 'changes' | 'items'> {
  items: ChangesetItem[];
}

export interface DeletedRow {
  revision_id: string;
  entity_type: string;
  entity_key: string;
  seq: number;
  label: string | null;
  deleted_at: string;
  deleted_by: string | null;
  deleted_by_name: string | null;
  client_id: string | null;
  changeset_id: string | null;
}

// ── Input checks ──────────────────────────────────────────────────────────

const uuid = z.uuid();
const entityType = z.string().trim().min(1).max(60);
const entityKey = z.string().trim().min(1).max(200);
const limit = z.number().int().min(1).max(200);
const title = z.string().trim().min(1).max(200);

function id(value: unknown, what: string): string {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw new ActionError(`${what} does not exist.`);
  return parsed.data;
}

function optionalId(value: unknown, what: string): string | null {
  return value === null || value === undefined ? null : id(value, what);
}

export function parseMode(value: unknown, verb = 'Restore'): RestoreMode {
  const parsed = z.enum(RESTORE_MODES).safeParse(value ?? 'draft');
  if (!parsed.success) throw new ActionError(`${verb} as "draft" or "publish".`);
  return parsed.data;
}

function parseLimit(value: unknown, fallback: number): number {
  if (value === undefined || value === null) return fallback;
  const parsed = limit.safeParse(value);
  if (!parsed.success) throw new ActionError('Ask for between 1 and 200 rows.');
  return parsed.data;
}

/** Where a newest-first list continues: the created_at and id of the last row shown. */
export interface Cursor {
  at: string;
  id: string;
}

function cursorArgs(cursor: Cursor | null | undefined) {
  if (!cursor) return {};
  if (
    !z.iso.datetime({ offset: true }).safeParse(cursor.at).success ||
    !uuid.safeParse(cursor.id).success
  ) {
    throw new ActionError('That page of results does not exist.');
  }
  return { p_before: cursor.at, p_before_id: cursor.id };
}

function parseTarget(type: unknown, key: unknown) {
  const t = entityType.safeParse(type);
  const k = entityKey.safeParse(key);
  if (!t.success || !k.success) throw new ActionError('That item does not exist.');
  return { type: t.data, key: k.data };
}

/** The data of an RPC result, or its error thrown as is (runAction turns it into a message). */
function unwrap<T>({ data, error }: { data: unknown; error: unknown }): T {
  if (error) throw error;
  return data as T;
}

// ── Versions ──────────────────────────────────────────────────────────────

/** An item's versions, newest first; `beforeSeq` pages further back. */
export async function listVersions(
  supabase: Client,
  input: { entityType: string; entityKey: string; limit?: number; beforeSeq?: number | null }
): Promise<VersionRow[]> {
  const { type, key } = parseTarget(input.entityType, input.entityKey);
  const beforeSeq = input.beforeSeq ?? null;
  if (
    beforeSeq !== null &&
    (!Number.isInteger(beforeSeq) || beforeSeq < 1 || beforeSeq > 2_147_483_647)
  ) {
    throw new ActionError('That version does not exist.');
  }
  return unwrap<VersionRow[]>(
    await supabase.rpc('list_versions', {
      p_entity_type: type,
      p_entity_key: key,
      p_limit: parseLimit(input.limit, 50),
      ...(beforeSeq === null ? {} : { p_before_seq: beforeSeq })
    })
  );
}

export interface RecentVersionRow extends VersionRow {
  entity_type: string;
  entity_key: string;
}

/** Every item's versions together, newest first (the Publishing history); `before` pages back. */
export async function listRecentVersions(
  supabase: Client,
  input: { limit?: number; before?: Cursor | null; entityType?: string | null } = {}
): Promise<RecentVersionRow[]> {
  const type = input.entityType ?? null;
  if (type !== null && !entityType.safeParse(type).success) {
    throw new ActionError('That item does not exist.');
  }
  return unwrap<RecentVersionRow[]>(
    await supabase.rpc('list_recent_versions', {
      p_limit: parseLimit(input.limit, 50),
      ...cursorArgs(input.before),
      ...(type === null ? {} : { p_entity_type: type })
    })
  );
}

/** One version with its content. */
export async function getVersion(supabase: Client, versionId: string): Promise<Version> {
  return unwrap<Version>(
    await supabase.rpc('get_version', { p_id: id(versionId, 'That version') })
  );
}

/**
 * Brings a version back as the open draft ('draft') or live ('publish'). Returns the queue id, or
 * the media id for an image (whose file comes back from the archive when it was deleted).
 */
export async function restoreVersion(
  supabase: Client,
  input: { versionId: string; mode?: RestoreMode; changesetId?: string | null }
): Promise<string> {
  const versionId = id(input.versionId, 'That version');
  const mode = parseMode(input.mode);
  const changesetId = optionalId(input.changesetId, 'That changeset');
  const version = await getVersion(supabase, versionId);
  const media = version.entity_type === 'media' ? [version.entity_key] : [];
  const before = await mediaFiles(supabase, media);
  const result = unwrap<string>(
    await supabase.rpc('restore_version', {
      p_revision_id: versionId,
      p_mode: mode,
      ...(changesetId ? { p_changeset_id: changesetId } : {})
    })
  );
  await followMediaFiles(supabase, before);
  return result;
}

// ── Changesets ────────────────────────────────────────────────────────────

/** Changesets, newest first; `before` (the last row's created_at and id) pages further back. */
export async function listChangesets(
  supabase: Client,
  input: { limit?: number; before?: Cursor | null } = {}
): Promise<ChangesetRow[]> {
  return unwrap<ChangesetRow[]>(
    await supabase.rpc('list_changesets', {
      p_limit: parseLimit(input.limit, 50),
      ...cursorArgs(input.before)
    })
  );
}

export async function getChangeset(supabase: Client, changesetId: string): Promise<Changeset> {
  return unwrap<Changeset>(
    await supabase.rpc('get_changeset', { p_id: id(changesetId, 'That changeset') })
  );
}

/**
 * Undoes a whole changeset as a new "Revert: …" changeset and returns its id. Fails (P0409, the
 * items listed) when someone changed one of its items afterwards.
 */
export async function revertChangeset(
  supabase: Client,
  input: { changesetId: string; mode?: RestoreMode }
): Promise<string> {
  const changesetId = id(input.changesetId, 'That changeset');
  const mode = parseMode(input.mode, 'Revert');
  const changeset = await getChangeset(supabase, changesetId);
  const media = changeset.items.filter((i) => i.entity_type === 'media').map((i) => i.entity_key);
  const before = await mediaFiles(supabase, media);
  const result = unwrap<string>(
    await supabase.rpc('revert_changeset', { p_id: changesetId, p_mode: mode })
  );
  await followMediaFiles(supabase, before);
  return result;
}

export async function beginChangeset(supabase: Client, name: string): Promise<string> {
  const parsed = title.safeParse(name);
  if (!parsed.success) throw new ActionError('Give the changeset a title (up to 200 characters).');
  return unwrap<string>(await supabase.rpc('begin_changeset', { p_title: parsed.data }));
}

export async function closeChangeset(supabase: Client, changesetId: string): Promise<void> {
  unwrap(await supabase.rpc('close_changeset', { p_id: id(changesetId, 'That changeset') }));
}

// ── Deleted items ─────────────────────────────────────────────────────────

/** Deleted items that can be restored (media included), newest first. */
export async function listDeleted(
  supabase: Client,
  input: { entityType?: string | null; limit?: number; offset?: number } = {}
): Promise<DeletedRow[]> {
  const type = input.entityType ?? null;
  if (type !== null && !entityType.safeParse(type).success) {
    throw new ActionError('That item does not exist.');
  }
  const max = input.limit ?? 100;
  if (!Number.isInteger(max) || max < 1 || max > 500) {
    throw new ActionError('Ask for between 1 and 500 rows.');
  }
  const offset = input.offset ?? 0;
  if (!Number.isInteger(offset) || offset < 0 || offset > 100_000) {
    throw new ActionError('Start from row 0 to 100000.');
  }
  return unwrap<DeletedRow[]>(
    await supabase.rpc('list_deleted', {
      p_limit: max,
      ...(offset ? { p_offset: offset } : {}),
      ...(type === null ? {} : { p_entity_type: type })
    })
  );
}

// ── Media files ───────────────────────────────────────────────────────────

interface MediaFile {
  path: string;
  deleted: boolean;
}

/** Moves an image's file to the archive (after delete_media) or back (after restore_media). */
export async function moveMediaFile(
  supabase: Client,
  path: string,
  to: 'archive' | 'library'
): Promise<void> {
  const [from, dest] =
    to === 'archive' ? [MEDIA_BUCKET, MEDIA_ARCHIVE_BUCKET] : [MEDIA_ARCHIVE_BUCKET, MEDIA_BUCKET];
  const { error } = await supabase.storage.from(from).move(path, path, { destinationBucket: dest });
  if (error) {
    throw new ActionError(
      to === 'archive'
        ? `The image was deleted, but its file could not be archived (${error.message}).`
        : `The image was restored, but its file could not be moved back (${error.message}).`
    );
  }
}

/** Path and deleted state of the given media rows. */
async function mediaFiles(supabase: Client, ids: string[]): Promise<Map<string, MediaFile>> {
  const files = new Map<string, MediaFile>();
  if (ids.length === 0) return files;
  const rows = unwrap<{ id: string; path: string; deleted_at: string | null }[]>(
    await supabase.from('media').select('id, path, deleted_at').in('id', ids)
  );
  for (const row of rows) files.set(row.id, { path: row.path, deleted: row.deleted_at !== null });
  return files;
}

/** After a restore or revert: move the file of every image whose deleted state changed. */
async function followMediaFiles(supabase: Client, before: Map<string, MediaFile>): Promise<void> {
  if (before.size === 0) return;
  const after = await mediaFiles(supabase, [...before.keys()]);
  for (const move of mediaMoves(before, after)) {
    await moveMediaFile(supabase, move.path, move.to);
  }
}

/** The file moves that make Storage match the rows: deleted → archive, restored → library. */
export function mediaMoves(
  before: ReadonlyMap<string, MediaFile>,
  after: ReadonlyMap<string, MediaFile>
): { path: string; to: 'archive' | 'library' }[] {
  const moves: { path: string; to: 'archive' | 'library' }[] = [];
  for (const [mediaId, was] of before) {
    const now = after.get(mediaId);
    if (!now || now.deleted === was.deleted) continue;
    moves.push({ path: now.path, to: now.deleted ? 'archive' : 'library' });
  }
  return moves;
}
