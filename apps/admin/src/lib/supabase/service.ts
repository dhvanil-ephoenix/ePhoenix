import 'server-only';
import type { Database } from '@ephoenix/db';
import { getPublicSupabaseEnv } from '@ephoenix/db/env';
import { createClient } from '@supabase/supabase-js';

/**
 * BYPASSES RLS. Used for two things only: sending admin invitations
 * (auth.admin.inviteUserByEmail, after requireOwner()) and reading a new
 * lead in /api/hooks/lead (after its shared secret is checked). Never import
 * it from a page, a client component or any other action.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not set in apps/admin/.env.local (copy it from `pnpm db:status`).'
    );
  }
  return createClient<Database>(getPublicSupabaseEnv().url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
