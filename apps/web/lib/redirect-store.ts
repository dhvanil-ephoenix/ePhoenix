import { createPublicClient } from '@ephoenix/db/public';
import { getRedirects } from '@ephoenix/db/queries';
import { createRedirectStore, type RedirectStore } from './redirects';

const STORE_KEY = Symbol.for('site.redirect-store');

/** How long a loaded redirect map is reused before the next request reloads it. */
export const REDIRECTS_TTL_MS = 60_000;

/**
 * The process-wide redirect store, shared by the proxy and /api/revalidate through globalThis
 * (they are separate bundles but run in the same Node.js process under `next start`).
 */
export function redirectStore(): RedirectStore {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: RedirectStore };
  holder[STORE_KEY] ??= createRedirectStore({
    load: () => getRedirects(createPublicClient()),
    ttlMs: REDIRECTS_TTL_MS,
    retryMs: 10_000,
    onError: (error) => console.error('[redirects] could not load the redirect map', error)
  });
  return holder[STORE_KEY];
}
