import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const NOTICES = new Set(['not-admin']);

/**
 * Ends the session on this device and goes to /login. A route handler (unlike
 * a Server Component) can write cookies, so the session cookie is really
 * cleared here; otherwise the proxy would still see a signed-in user and
 * send /login straight back to /dashboard.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: 'local' });

  const url = new URL('/login', request.url);
  const error = request.nextUrl.searchParams.get('error');
  if (error && NOTICES.has(error)) url.searchParams.set('error', error);
  return NextResponse.redirect(url);
}
