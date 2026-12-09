import { draftMode } from 'next/headers';
import { NextResponse } from 'next/server';
import { PREVIEW_COOKIE, PREVIEW_MAX_AGE_SECONDS, loadPreviewDrafts } from '@/lib/preview';
import {
  PREVIEW_RESPONSE_HEADERS,
  previewCookieOptions,
  previewQuerySchema,
  safeRedirectPath
} from '@/lib/preview-route';

const invalid = () =>
  new NextResponse(
    'This preview link is invalid or has expired. Open a new preview from the admin.',
    {
      status: 401,
      headers: { ...PREVIEW_RESPONSE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }
    }
  );

/**
 * GET /api/preview?token=<raw>&path=/x
 *
 * The admin opens this link for one draft. The token must be 64 hex characters and match an open,
 * unexpired draft (preview_drafts). Then draft mode is enabled, the token moves into an httpOnly
 * cookie and the editor is redirected to the page, so the token leaves the address bar.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const query = previewQuerySchema.safeParse({
    token: url.searchParams.get('token') ?? undefined,
    path: url.searchParams.get('path') ?? undefined
  });
  if (!query.success) return invalid();

  let drafts: Awaited<ReturnType<typeof loadPreviewDrafts>>;
  try {
    drafts = await loadPreviewDrafts(query.data.token);
  } catch (error) {
    console.error('[preview] could not check the preview token', error);
    return new NextResponse('Preview is unavailable right now.', {
      status: 503,
      headers: { ...PREVIEW_RESPONSE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
  if (drafts.length === 0) return invalid();

  (await draftMode()).enable();
  const response = NextResponse.redirect(
    new URL(safeRedirectPath(query.data.path), url.origin),
    307
  );
  for (const [name, value] of Object.entries(PREVIEW_RESPONSE_HEADERS))
    response.headers.set(name, value);
  response.cookies.set(
    PREVIEW_COOKIE,
    query.data.token,
    previewCookieOptions(request.url, PREVIEW_MAX_AGE_SECONDS)
  );
  return response;
}
