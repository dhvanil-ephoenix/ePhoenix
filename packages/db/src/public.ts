import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { getPublicSupabaseEnv } from './env';

/**
 * Anonymous, cookie-free client for server-side reads of public content
 * (the public site). It never holds a session, so RLS always applies as
 * `anon`.
 */
export function createPublicClient(): SupabaseClient<Database> {
  const { url, anonKey } = getPublicSupabaseEnv();
  return createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}
