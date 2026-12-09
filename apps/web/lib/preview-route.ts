import { isInternalPath } from '@ephoenix/content';
import { z } from 'zod';
import { previewTokenSchema } from './preview';

/** Query of /api/preview: the raw token and the page to open. */
export const previewQuerySchema = z.object({
  token: previewTokenSchema,
  path: z.string().optional()
});

/**
 * The page to send the editor to: a same-site path only (no //host, no scheme, no backslashes,
 * no query). Anything else falls back to the home page, so the route can never redirect off-site.
 */
export function safeRedirectPath(value: string | null | undefined): string {
  const path = value?.trim() ?? '';
  return path && isInternalPath(path) ? path : '/';
}

/** Cookie options for the preview token: httpOnly, Lax, secure on https, 30 minutes. */
export function previewCookieOptions(requestUrl: string, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: new URL(requestUrl).protocol === 'https:',
    path: '/',
    maxAge
  };
}

/** Headers for every preview response: never cached, and the token never leaks via Referer. */
export const PREVIEW_RESPONSE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer'
} as const;
