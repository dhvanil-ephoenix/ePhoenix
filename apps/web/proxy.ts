import { NextResponse, type NextRequest } from 'next/server';
import { redirectStore } from '@/lib/redirect-store';
import { resolveRedirect } from '@/lib/redirects';
import {
  LEAD_TOKEN_COOKIE,
  issueToken,
  leadFormSecret,
  needsNewToken,
  tokenCookieOptions
} from '@/lib/lead-token';

/** An IndexNow key file at the site root: /<32 hex>.txt */
const INDEXNOW_FILE = /^\/([a-f0-9]{32})\.txt$/;

/**
 * Runs before page routes (see `config.matcher`):
 * 1. /<key>.txt is answered by the IndexNow key route (it 404s unless the key is the configured one);
 * 2. a redirect from the redirects table (301 or 308, as stored), followed to its final target;
 * 3. otherwise canonicalisation: upper case, a trailing slash or repeated slashes get a 308;
 * 4. pages served as they are get the lead form's fill-time cookie on a visitor's first view.
 * Redirects are answered in a single hop and keep the query string.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return NextResponse.next();
  const { pathname } = request.nextUrl;

  const indexNow = INDEXNOW_FILE.exec(pathname);
  if (indexNow) return NextResponse.rewrite(new URL(`/api/indexnow/${indexNow[1]}`, request.url));

  const target = resolveRedirect(pathname, await redirectStore().get());
  if (target) {
    // A plain URL: NextURL would re-append the trailing slash it saw on the request.
    const url = new URL(request.url);
    url.pathname = target.path;
    return NextResponse.redirect(url, target.status);
  }

  const response = NextResponse.next();
  const secret = leadFormSecret();
  if (secret && needsNewToken(request.cookies.get(LEAD_TOKEN_COOKIE)?.value, secret)) {
    response.cookies.set(
      LEAD_TOKEN_COOKIE,
      issueToken(secret),
      tokenCookieOptions(request.nextUrl.protocol === 'https:')
    );
  }
  return response;
}

export const config = {
  matcher: [
    // Pages only: not Next.js internals, API routes, generated images, metadata files or files.
    '/((?!_next/|api/|og(?:/|$)|sitemaps/|sitemap\\.xml|robots\\.txt|llms\\.txt|favicon\\.ico|.*\\.[a-zA-Z0-9]+$).*)',
    // IndexNow key files.
    '/([a-f0-9]{32})\\.txt'
  ]
};
