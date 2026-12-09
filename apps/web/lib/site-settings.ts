import { SITE_SETTINGS_KEY, siteSettingsDraftSchema, type SiteSettings } from '@ephoenix/db';
import { createPublicClient } from '@ephoenix/db/public';
import { getSiteSettings } from '@ephoenix/db/queries';
import { cacheLife, cacheTag } from 'next/cache';
import { currentDrafts, findDraft, type PreviewDraft } from './preview';

/** Cache tag for site_settings. Publishing revalidates it via POST /api/revalidate. */
export const SITE_SETTINGS_TAG = 'site-settings';

/**
 * The published site_settings row, read with the anonymous client (RLS applies as `anon`).
 * Cached under 'site-settings' with the 'max' profile; in draft mode Next.js re-runs it per request.
 */
export async function loadSiteSettings(): Promise<SiteSettings> {
  'use cache';
  cacheTag(SITE_SETTINGS_TAG);
  cacheLife('max');
  return getSiteSettings(createPublicClient());
}

/**
 * Overlays a site_settings draft on the live row. The draft is validated with the same schema the
 * admin saves it with; an invalid draft is ignored (the live row wins). id and updated_at always
 * come from the live row.
 */
export function overlaySiteSettings(
  live: SiteSettings,
  drafts: readonly PreviewDraft[]
): SiteSettings {
  const payload = findDraft(drafts, 'site_settings', SITE_SETTINGS_KEY);
  if (payload === undefined) return live;
  const parsed = siteSettingsDraftSchema.safeParse(payload);
  if (!parsed.success) return live;
  return { ...live, ...parsed.data, id: live.id, updated_at: live.updated_at };
}

/** Site settings for this request: the published row, with the preview draft on top in draft mode. */
export async function getSettings(): Promise<SiteSettings> {
  const live = await loadSiteSettings();
  const drafts = await currentDrafts();
  return drafts.length ? overlaySiteSettings(live, drafts) : live;
}
