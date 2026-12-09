import { globalSchemas, type GlobalKey, type GlobalValue } from '@ephoenix/content';
import { createPublicClient } from '@ephoenix/db/public';
import { getGlobal } from '@ephoenix/db/queries';
import { cacheLife, cacheTag } from 'next/cache';
import { currentDrafts, findDraft, type PreviewDraft } from './preview';

/** Cache tag for one global; matches the tags publishing sends ('global:header_nav', ...). */
export const globalTag = (key: GlobalKey) => `global:${key}` as const;

/** The published value of a global (validated by @ephoenix/db), or null when it is not set. */
export async function loadGlobal<K extends GlobalKey>(key: K): Promise<GlobalValue<K> | null> {
  'use cache';
  cacheTag(globalTag(key));
  cacheLife('max');
  return (await getGlobal(createPublicClient(), key)) as GlobalValue<K> | null;
}

/** Applies a preview draft of a global; an invalid draft leaves the live value in place. */
export function overlayGlobal<K extends GlobalKey>(
  key: K,
  live: GlobalValue<K> | null,
  drafts: readonly PreviewDraft[]
): GlobalValue<K> | null {
  const payload = findDraft(drafts, 'global', key);
  if (payload === undefined) return live;
  const parsed = globalSchemas[key].safeParse(payload);
  return parsed.success ? (parsed.data as GlobalValue<K>) : live;
}

/** A global for this request: published, with the preview draft on top in draft mode. */
export async function getGlobalValue<K extends GlobalKey>(key: K): Promise<GlobalValue<K> | null> {
  const live = await loadGlobal(key);
  const drafts = await currentDrafts();
  return drafts.length ? overlayGlobal(key, live, drafts) : live;
}
