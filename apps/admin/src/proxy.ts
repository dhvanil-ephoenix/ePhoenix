import { createServerClient } from '@ephoenix/db/server';
import { NextResponse, type NextRequest } from 'next/server';

// Reachable without a session.
// /api/hooks authenticates with its own shared secret; /api/mcp with an AI agent's OAuth bearer
// token (features/mcp/context.ts), and /.well-known serves the public OAuth metadata it points to.
const PUBLIC_PATHS = [
  '/login',
  '/logout',
  '/auth/confirm',
  '/api/hooks',
  '/api/mcp',
  '/.well-known/oauth-protected-resource'
];

/**
 * Refreshes the Supabase session cookie on every request and sends
 * signed-out visitors to /login. Admin rights (the admins row) are checked
 * in the dashboard layout and every page through requireAdmin(), where a
 * database round trip is acceptable.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient({
    getAll: () => request.cookies.getAll(),
    setAll: (toSet) => {
      toSet.forEach(({ name, value }) => request.cookies.set(name, value));
      response = NextResponse.next({ request });
      toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    }
  });

  // getClaims() verifies the JWT and refreshes the session when needed.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!signedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    // The login page re-checks `next` with safeRedirectPath().
    url.search =
      pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  if (signedIn && pathname === '/login') {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: [
    // Skip Next.js internals and static files.
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)'
  ]
};
