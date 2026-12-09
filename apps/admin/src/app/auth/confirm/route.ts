import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { safeRedirectPath } from '@/lib/safe-path';
import { createClient } from '@/lib/supabase/server';

const TYPES = new Set<EmailOtpType>(['invite', 'recovery', 'email']);

/**
 * Landing page of invitation emails: verifies the one-time token hash on the
 * server (it never sits in a URL fragment), which signs the user in, then
 * sends them on to `next` (by default the page where they set a password).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get('token_hash');
  const type = params.get('type') as EmailOtpType | null;
  const next = safeRedirectPath(params.get('next'), '/dashboard/account');

  if (tokenHash && type && TYPES.has(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, request.url));
  }
  const login = new URL('/login', request.url);
  login.searchParams.set('error', 'link-expired');
  return NextResponse.redirect(login);
}
