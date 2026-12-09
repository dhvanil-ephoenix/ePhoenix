import { createServerClient as createSsrClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { getPublicSupabaseEnv } from './env';

export type { CookieOptions };

export interface CookieToSet {
  name: string;
  value: string;
  options: CookieOptions;
}

/**
 * The cookie API the client needs. Next.js' `await cookies()` matches it
 * (`getAll` + `set`). A middleware/proxy can pass `setAll` instead, to write
 * the refreshed session onto both the request and the response.
 */
export interface CookieStore {
  getAll(): { name: string; value: string }[];
  set?(name: string, value: string, options?: CookieOptions): unknown;
  setAll?(cookies: CookieToSet[]): void;
}

/**
 * Per-request client acting as the signed-in user (session in cookies), so
 * every query runs under RLS as that user.
 *
 * In a Server Component the cookie store is read-only and writes throw; that
 * is safe to ignore because the proxy refreshes the session on every request.
 */
export function createServerClient(cookieStore: CookieStore): SupabaseClient<Database> {
  const { url, anonKey } = getPublicSupabaseEnv();
  return createSsrClient<Database>(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        if (cookieStore.setAll) {
          cookieStore.setAll(toSet);
          return;
        }
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set?.(name, value, options));
        } catch {
          // Read-only cookies (Server Component): the proxy refreshes the session.
        }
      }
    }
  });
}
