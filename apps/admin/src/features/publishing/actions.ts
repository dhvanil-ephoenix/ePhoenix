'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ActionError, runAction, type ActionResult } from '@/lib/action-result';
import { requireAdmin } from '@/lib/auth';
import * as core from './core';
import type { EditableKind } from './entities';

// The admin's publishing actions: the signed-in admin's client, then the shared engine (core.ts),
// which the MCP endpoint uses too.

function refresh() {
  revalidatePath('/dashboard', 'layout');
}

/** Saves the form as the entity's open draft. Live content is untouched. */
export async function saveDraft(
  kind: EditableKind,
  value: unknown,
  key?: string
): Promise<ActionResult<string>> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    const id = await core.saveFormDraft(supabase, kind, value, key);
    refresh();
    return id;
  });
}

/** Saves the form and publishes it at once. */
export async function saveAndPublish(
  kind: EditableKind,
  value: unknown,
  key?: string
): Promise<ActionResult<string>> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    const id = await core.saveFormDraft(supabase, kind, value, key);
    await core.publishDraft(supabase, id);
    refresh();
    return id;
  });
}

/** Saves the form and schedules it; returns the minute it will go live. */
export async function saveAndSchedule(
  kind: EditableKind,
  value: unknown,
  at: string,
  key?: string
): Promise<ActionResult<string>> {
  return runAction(async () => {
    const when = z.iso.datetime({ offset: true }).safeParse(at);
    if (!when.success) throw new ActionError('Pick a valid date and time.');
    const { supabase } = await requireAdmin();
    const id = await core.saveFormDraft(supabase, kind, value, key);
    const publishAt = await core.scheduleDraft(supabase, id, when.data);
    refresh();
    return publishAt;
  });
}

/**
 * Saves the form and returns a 30-minute preview link on the public site for `path`, or by
 * default where the saved draft lives on the site (see core.draftPreviewPath).
 */
export async function saveAndPreview(
  kind: EditableKind,
  value: unknown,
  key?: string,
  path?: string
): Promise<ActionResult<{ queueId: string; url: string }>> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    const id = await core.saveFormDraft(supabase, kind, value, key);
    const url = await core.previewLink(
      supabase,
      id,
      path ?? (await core.draftPreviewPath(supabase, id))
    );
    refresh();
    return { queueId: id, url };
  });
}

/** Deletes a keyed row (page or collection item) at once; a copy stays in its history. */
export async function deleteEntity(kind: EditableKind, key: string): Promise<ActionResult> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    await core.deleteItem(supabase, kind, key);
    refresh();
    return undefined;
  });
}

export async function publishNow(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    await core.publishDraft(supabase, id);
    refresh();
    return undefined;
  });
}

export async function scheduleDraft(id: string, at: string): Promise<ActionResult<string>> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    const publishAt = await core.scheduleDraft(supabase, id, at);
    refresh();
    return publishAt;
  });
}

export async function unscheduleDraft(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    await core.unscheduleDraft(supabase, id);
    refresh();
    return undefined;
  });
}

export async function discardDraft(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    await core.discardDraft(supabase, id);
    refresh();
    return undefined;
  });
}

/** A preview link for an existing open draft (Publishing screen), where it lives on the site. */
export async function previewDraft(id: string, path?: string): Promise<ActionResult<string>> {
  return runAction(async () => {
    const { supabase } = await requireAdmin();
    return core.previewLink(supabase, id, path ?? (await core.draftPreviewPath(supabase, id)));
  });
}
