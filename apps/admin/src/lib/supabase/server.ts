import 'server-only';
import { createServerClient } from '@ephoenix/db/server';
import { cookies } from 'next/headers';

/**
 * Per-request client acting as the signed-in admin. Every query runs under
 * RLS as that user, so the admin never needs the service-role key.
 */
export async function createClient() {
  return createServerClient(await cookies());
}
