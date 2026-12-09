import { draftMode } from 'next/headers';
import { NextResponse } from 'next/server';
import { PREVIEW_COOKIE } from '@/lib/preview';
import {
  PREVIEW_RESPONSE_HEADERS,
  previewCookieOptions,
  safeRedirectPath
} from '@/lib/preview-route';

/**
 * Ends preview: disables draft mode, clears the token cookie and goes back to a same-site page
 * (?path=/x, or the home page). POST from the preview bar's form; GET for a direct link.
 */
async function exitPreview(request: Request): Promise<Response> {
  (await draftMode()).disable();
  const url = new URL(request.url);
  const response = NextResponse.redirect(
    new URL(safeRedirectPath(url.searchParams.get('path')), url.origin),
    303
  );
  for (const [name, value] of Object.entries(PREVIEW_RESPONSE_HEADERS))
    response.headers.set(name, value);
  response.cookies.set(PREVIEW_COOKIE, '', previewCookieOptions(request.url, 0));
  return response;
}

export const GET = exitPreview;
export const POST = exitPreview;
