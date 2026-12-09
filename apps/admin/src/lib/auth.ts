import 'server-only';
import type { AdminRole } from '@ephoenix/db';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';

/** Sends the browser to /logout, which can clear the session cookie (a Server
 * Component can't) and then lands on /login with an optional notice. */
function signOutAndRedirect(error?: 'not-admin'): never {
  redirect(error ? `/logout?error=${error}` : '/logout');
}

/**
 * Gate for every admin page and server action: signed in AND listed in
 * public.admins. A signed-in user who is not an admin is signed out, so a
 * stray account can never see the panel. Cached per request so the layout,
 * the page and its actions share one lookup.
 *
 * A failed lookup (network error, rejected token) is NOT treated as "not an
 * admin": signing out on a transient error would revoke the session while
 * the browser keeps its cookie, and the proxy would then bounce
 * /login ↔ /dashboard. It retries once and otherwise surfaces on the error
 * page.
 */
export const requireAdmin = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  // No user, or a revoked session the cookie still points at: clear it.
  if (!user) signOutAndRedirect();

  const lookup = () => supabase.from('admins').select('role').eq('user_id', user.id).maybeSingle();
  let result = await lookup();
  if (result.error) {
    console.error('Admin check failed, retrying', result.error);
    result = await lookup();
  }
  if (result.error) {
    console.error('Admin check failed twice', result.error);
    throw new Error('Could not verify admin access. Reload the page to try again.');
  }
  if (!result.data) signOutAndRedirect('not-admin');

  return { supabase, user, role: result.data.role as AdminRole };
});

/**
 * requireAdmin() plus the owner role. A signed-in editor gets a 404 rather
 * than a hint that the page exists.
 */
export const requireOwner = cache(async () => {
  const admin = await requireAdmin();
  if (admin.role !== 'owner') notFound();
  return admin;
});
