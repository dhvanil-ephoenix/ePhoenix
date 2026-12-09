import { z } from 'zod';

const siteUrlSchema = z
  .url({ protocol: /^https?$/, error: 'must be an absolute http(s) URL' })
  .transform((value) => new URL(value))
  .refine((url) => url.pathname === '/' && !url.search && !url.hash, {
    error: 'must be an origin only (no path, query or hash)'
  })
  .transform((url) => url.origin);

/**
 * Validates a site origin such as `https://www.example.com` and returns it without a trailing
 * slash. Throws on anything that is not a bare http(s) origin.
 */
export function parseSiteUrl(value: unknown, name = 'NEXT_PUBLIC_SITE_URL'): string {
  const parsed = siteUrlSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`${name} ${parsed.error.issues[0]?.message ?? 'is invalid'}`);
  }
  return parsed.data;
}

/** The canonical site origin from NEXT_PUBLIC_SITE_URL. */
export function getSiteUrl(): string {
  return parseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
}

/**
 * Canonical form of a URL path: leading slash, no query or hash, no repeated slashes,
 * lower case, and no trailing slash (except the root itself).
 */
export function normalizePath(path: string): string {
  const bare = path.split(/[?#]/, 1)[0] ?? '';
  const collapsed = `/${bare}`.replace(/\/{2,}/g, '/').toLowerCase();
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, '') || '/' : '/';
}

/** Absolute canonical URL for a path. The root is the bare origin (no trailing slash). */
export function absoluteUrl(siteUrl: string, path: string): string {
  const normalized = normalizePath(path);
  return normalized === '/' ? siteUrl : `${siteUrl}${normalized}`;
}

/** Resolves a possibly relative asset URL (for example an image) against the site origin. */
export function absoluteAssetUrl(siteUrl: string, url: string): string {
  return new URL(url, `${siteUrl}/`).toString();
}
