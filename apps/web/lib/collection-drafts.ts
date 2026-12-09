import { collections, type CollectionType } from '@ephoenix/content';
import type { PreviewDraft } from './preview';

/**
 * Overlays preview drafts of one collection (entity_type = the collection key, entity_key = the
 * row id) on the published rows a block loaded:
 * - a draft of a listed row replaces it (or removes it when the draft unpublishes it);
 * - a draft of a row the block asked for by id, or of any row when the block shows them all, is
 *   added where its id sits in the requested order (or at the end).
 * Drafts that fail the collection schema are ignored.
 */
export function overlayCollection<T extends { id: string }>(
  type: CollectionType,
  rows: readonly T[],
  requestedIds: readonly string[] | null | undefined,
  drafts: readonly PreviewDraft[]
): T[] {
  const schema = collections[type].schema;
  let out = [...rows];
  const wanted = requestedIds?.length ? requestedIds : null;
  for (const draft of drafts) {
    if (draft.entity_type !== type) continue;
    const parsed = schema.safeParse(draft.payload);
    if (!parsed.success) continue;
    const row = { ...(parsed.data as object), id: draft.entity_key } as T & { published?: boolean };
    const at = out.findIndex((existing) => existing.id === draft.entity_key);
    if (row.published === false) {
      if (at >= 0) out = out.filter((_, index) => index !== at);
      continue;
    }
    if (at >= 0) {
      out[at] = row;
    } else if (!wanted || wanted.includes(draft.entity_key)) {
      out.push(row);
      if (wanted) out.sort((a, b) => wanted.indexOf(a.id) - wanted.indexOf(b.id));
    }
  }
  return out;
}
