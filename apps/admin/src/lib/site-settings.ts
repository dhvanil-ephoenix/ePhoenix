import 'server-only';
import type { SiteSettings } from '@ephoenix/db';
import { createPublicClient } from '@ephoenix/db/public';
import { getMedia, getSiteSettings, mediaUrl } from '@ephoenix/db/queries';
import { cache } from 'react';

/**
 * The published site_settings row, read once per request with the anon client (site_settings is
 * public). Null when the read fails, so a database hiccup never takes the shell down; callers then
 * show neutral copy and the neutral accent.
 */
const readSettings = cache(async (): Promise<SiteSettings | null> => {
  try {
    return await getSiteSettings(createPublicClient());
  } catch (error) {
    console.error('Could not read site_settings', error);
    return null;
  }
});

/** The site name from site_settings, or null. */
export const getSiteName = cache(async (): Promise<string | null> => {
  const settings = await readSettings();
  return settings?.name.trim() || null;
});

/** The site's brand colour (site_settings.theme.primary, #rrggbb), or null. */
export const getBrandColour = cache(async (): Promise<string | null> => {
  const theme = (await readSettings())?.theme;
  const primary =
    theme && typeof theme === 'object' && !Array.isArray(theme) ? theme.primary : undefined;
  return typeof primary === 'string' ? primary : null;
});

/** The site's logo (site_settings.logo_media_id) as an image URL and its alt text, or null. */
export const getSiteLogo = cache(async (): Promise<{ url: string; alt: string } | null> => {
  const id = (await readSettings())?.logo_media_id;
  if (!id) return null;
  try {
    const media = await getMedia(createPublicClient(), id);
    return media && !media.deleted_at ? { url: mediaUrl(media.path), alt: media.alt } : null;
  } catch (error) {
    console.error('Could not read the site logo', error);
    return null;
  }
});

/** "<site name> Admin", or plain "Admin" when the name is unknown. */
export function adminTitle(siteName: string | null): string {
  return siteName ? `${siteName} Admin` : 'Admin';
}
