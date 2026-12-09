import 'server-only';
import * as core from '@/features/publishing/core';
import type { EditableKind } from '@/features/publishing/entities';
import { requireAdmin } from '@/lib/auth';

export type { DraftInfo, Editable } from '@/features/publishing/core';

/**
 * What an edit screen shows: the open draft if there is one, otherwise the
 * live value, plus the draft's status for the publish bar. `key` is the row
 * id for keyed kinds (pages, collections).
 */
export async function loadEditable(
  kind: EditableKind,
  key?: string
): Promise<core.Editable | null> {
  const { supabase } = await requireAdmin();
  return core.loadEditable(supabase, kind, key);
}
