'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { listRefOptions } from '@/features/collections/ref-options';
import { ActionError, runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin } from '@/lib/auth';
import {
  getChangeset as readChangeset,
  getVersion as readVersion,
  listDeleted as readDeleted,
  listVersions as readVersions,
  parseMode,
  restoreVersion as restore,
  revertChangeset as revert,
  type Changeset,
  type DeletedRow,
  type RestoreMode,
  type Version,
  type VersionRow
} from './core';
import type { NameRequest } from './labels';

/**
 * The admin's history actions: requireAdmin(), then the shared core (./core), which checks the
 * inputs. Writes refresh every dashboard screen, since a restore or a revert can touch any of them.
 */

const PAGE = 20;
const idSchema = z.uuid();
const seqSchema = z.number().int().min(1).max(2_147_483_647).nullable();

function checkId(value: unknown, what: string): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new ActionError(`${what} does not exist.`);
  return parsed.data;
}

function refresh() {
  revalidatePath('/dashboard', 'layout');
}

/** One page of an item's versions, newest first, and whether there are older ones. */
export async function listVersions(
  entityType: string,
  entityKey: string,
  beforeSeq: number | null = null
): Promise<ActionResult<{ versions: VersionRow[]; more: boolean }>> {
  return runAction(async () => {
    const seq = seqSchema.safeParse(beforeSeq);
    if (!seq.success) throw new ActionError('That version does not exist.');
    const { supabase } = await requireAdmin();
    const rows = await readVersions(supabase, {
      entityType,
      entityKey,
      limit: PAGE + 1,
      beforeSeq: seq.data
    });
    return { versions: rows.slice(0, PAGE), more: rows.length > PAGE };
  });
}

export async function getVersion(versionId: string): Promise<ActionResult<Version>> {
  return runAction(async () => {
    const id = checkId(versionId, 'That version');
    const { supabase } = await requireAdmin();
    return readVersion(supabase, id);
  });
}

/** The content of two versions at once (null for a missing id: an item that did not exist). */
export async function getVersionPair(
  beforeId: string | null,
  afterId: string | null
): Promise<ActionResult<{ before: Version | null; after: Version | null }>> {
  return runAction(async () => {
    const b = beforeId === null ? null : checkId(beforeId, 'That version');
    const a = afterId === null ? null : checkId(afterId, 'That version');
    const { supabase } = await requireAdmin();
    const [before, after] = await Promise.all([
      b ? readVersion(supabase, b) : null,
      a ? readVersion(supabase, a) : null
    ]);
    return { before, after };
  });
}

/** Brings a version back as a draft or live; returns the queue id (or the media id). */
export async function restoreVersion(
  versionId: string,
  mode: RestoreMode = 'draft'
): Promise<ActionResult<string>> {
  return runAction(async () => {
    const id = checkId(versionId, 'That version');
    const parsedMode = parseMode(mode);
    const { supabase } = await requireAdmin();
    const result = await restore(supabase, { versionId: id, mode: parsedMode });
    refresh();
    return result;
  });
}

export async function getChangeset(changesetId: string): Promise<ActionResult<Changeset>> {
  return runAction(async () => {
    const id = checkId(changesetId, 'That changeset');
    const { supabase } = await requireAdmin();
    return readChangeset(supabase, id);
  });
}

/** Reverts a changeset as drafts or live; returns the new "Revert: …" changeset's id. */
export async function revertChangeset(
  changesetId: string,
  mode: RestoreMode = 'draft'
): Promise<ActionResult<string>> {
  return runAction(async () => {
    const id = checkId(changesetId, 'That changeset');
    const parsedMode = parseMode(mode, 'Revert');
    const { supabase } = await requireAdmin();
    const result = await revert(supabase, { changesetId: id, mode: parsedMode });
    refresh();
    return result;
  });
}

export async function listDeleted(): Promise<ActionResult<DeletedRow[]>> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    return readDeleted(supabase);
  });
}

const nameRequestSchema = z.object({
  media: z.array(z.uuid()).max(200),
  refs: z.array(z.object({ collection: z.string(), ids: z.array(z.uuid()).max(200) })).max(20)
});

/** Names for the ids a compare view shows: media by alt text, collection rows by their label. */
export async function lookupNames(
  request: NameRequest
): Promise<ActionResult<Record<string, string>>> {
  return runAction(async () => {
    const parsed = nameRequestSchema.safeParse(request);
    if (!parsed.success) throw new ActionError('Those items do not exist.');
    const { media, refs } = parsed.data;
    const { supabase } = await requireAdmin();
    const names: Record<string, string> = {};
    if (media.length > 0) {
      const { data, error } = await supabase.from('media').select('id, alt').in('id', media);
      if (error) throw error;
      for (const row of data) names[row.id] = row.alt;
    }
    const lists = await Promise.all(
      refs.map((r) => listRefOptions(r.collection as NameRequest['refs'][number]['collection']))
    );
    for (const [i, list] of lists.entries()) {
      if (!list.ok) continue;
      const wanted = new Set(refs[i]!.ids);
      for (const option of list.data) if (wanted.has(option.id)) names[option.id] = option.label;
    }
    return names;
  });
}
