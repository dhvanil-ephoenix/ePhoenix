import { PAGE_PATH, pageDraftSchema, pageTag } from '@ephoenix/content';
import { createPublicClient } from '@ephoenix/db/public';
import { getPageByPath, listPagePaths } from '@ephoenix/db/queries';
import { cacheLife, cacheTag } from 'next/cache';
import { currentDrafts, type PreviewDraft } from './preview';

export const PAGES_TAG = 'pages';

export { pageTag };

export type PageRecord = NonNullable<Awaited<ReturnType<typeof getPageByPath>>>;

/** The published page at a path, or null. Cached under its own tag and 'pages'. */
export async function loadPage(path: string): Promise<PageRecord | null> {
  'use cache';
  cacheTag(pageTag(path), PAGES_TAG);
  cacheLife('max');
  return getPageByPath(createPublicClient(), path);
}

/** Every published page path (for generateStaticParams and the sitemap). */
export async function loadPagePaths(): Promise<Awaited<ReturnType<typeof listPagePaths>>> {
  'use cache';
  cacheTag(PAGES_TAG);
  cacheLife('max');
  return listPagePaths(createPublicClient());
}

/**
 * Applies a page draft. A draft of an existing page is matched by page id (the queue key), so a
 * path change still previews; a draft of a page that is not published yet is matched by its path.
 * The draft is validated with the schema the admin saves it with; an invalid draft leaves the live
 * page as it is.
 */
export function overlayPage(
  path: string,
  live: PageRecord | null,
  drafts: readonly PreviewDraft[]
): PageRecord | null {
  for (const draft of drafts) {
    if (draft.entity_type !== 'page') continue;
    const parsed = pageDraftSchema.safeParse(draft.payload);
    if (!parsed.success) continue;
    const matches = live ? draft.entity_key === live.id : parsed.data.path === path;
    if (!matches) continue;
    return {
      ...(live ?? { id: draft.entity_key, updated_at: new Date(0).toISOString() }),
      path: parsed.data.path,
      title: parsed.data.title,
      seo: parsed.data.seo,
      sections: parsed.data.sections
    } as PageRecord;
  }
  return live;
}

/** The page at a path for this request: published, with its preview draft on top in draft mode. */
export async function getPage(path: string): Promise<PageRecord | null> {
  const live = await loadPage(path);
  const drafts = await currentDrafts();
  return drafts.length ? overlayPage(path, live, drafts) : live;
}

/** The URL path for catch-all route segments, or null when it cannot be a page path. */
export function pathFromSegments(segments: readonly string[]): string | null {
  const path = `/${segments.join('/')}`;
  return path !== '/' && path.length <= 200 && PAGE_PATH.test(path) ? path : null;
}
