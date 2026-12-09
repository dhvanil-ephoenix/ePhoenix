import { isInternalPath } from '@ephoenix/content';
import { z } from 'zod';

/** Tag publishing sends when redirects change. */
export const REDIRECTS_TAG = 'redirects';

export interface RedirectTarget {
  path: string;
  status: 301 | 308;
}

export type RedirectMap = ReadonlyMap<string, RedirectTarget>;

const rowSchema = z.object({
  source_path: z.string().refine(isInternalPath),
  target_path: z.string().refine(isInternalPath),
  status: z.union([z.literal(301), z.literal(308)])
});

/** Builds the lookup map from redirect rows; rows that are not valid site paths are dropped. */
export function buildRedirectMap(rows: readonly unknown[]): RedirectMap {
  const map = new Map<string, RedirectTarget>();
  for (const row of rows) {
    const ok = rowSchema.safeParse(row);
    if (!ok.success || ok.data.source_path === ok.data.target_path || ok.data.source_path === '/')
      continue;
    map.set(ok.data.source_path, { path: ok.data.target_path, status: ok.data.status });
  }
  return map;
}

/**
 * Canonical form of a request path: repeated slashes collapsed, no trailing slash (except the
 * root) and lower case. Percent-encoded bytes are left encoded.
 */
export function canonicalPath(pathname: string): string {
  const collapsed = pathname.replace(/\/{2,}/g, '/').toLowerCase();
  if (collapsed === '' || collapsed === '/') return '/';
  return collapsed.replace(/\/+$/, '') || '/';
}

const MAX_HOPS = 5;

/**
 * Where a request should go, or null to serve it as is. Canonicalisation and any redirect are
 * combined into a single response so a visitor never follows a chain:
 * - a redirect for the canonical path wins, with its own status (followed up to 5 hops; loops stop);
 * - otherwise a path that is not canonical gets a 308 to its canonical form.
 */
export function resolveRedirect(pathname: string, map: RedirectMap): RedirectTarget | null {
  const canonical = canonicalPath(pathname);
  const seen = new Set<string>([canonical]);
  let current = canonical;
  let permanent308 = false;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const next = map.get(current);
    if (!next || seen.has(next.path)) break;
    permanent308 ||= next.status === 308;
    seen.add(next.path);
    current = next.path;
  }
  if (current !== canonical) return { path: current, status: permanent308 ? 308 : 301 };
  return canonical !== pathname ? { path: canonical, status: 308 } : null;
}

export interface RedirectStore {
  get(): Promise<RedirectMap>;
  invalidate(): void;
}

/**
 * Lazily loaded redirect map with a time-to-live. The proxy cannot use 'use cache' tags, so the
 * map is held in memory: loaded on the first request, reused for `ttlMs`, and dropped early by
 * invalidate() when publishing revalidates the 'redirects' tag (same process). A failed load
 * returns an empty map and is retried after `retryMs`, so the site keeps serving pages.
 */
export function createRedirectStore(options: {
  load: () => Promise<readonly unknown[]>;
  ttlMs: number;
  retryMs: number;
  now?: () => number;
  onError?: (error: unknown) => void;
}): RedirectStore {
  const now = options.now ?? Date.now;
  let map: RedirectMap | null = null;
  let expiresAt = 0;
  let pending: Promise<RedirectMap> | null = null;
  let generation = 0;

  return {
    async get() {
      if (map && now() < expiresAt) return map;
      if (pending) return pending;
      const started = generation;
      pending = options
        .load()
        .then((rows) => {
          const built = buildRedirectMap(rows);
          if (started === generation) {
            map = built;
            expiresAt = now() + options.ttlMs;
          }
          return built;
        })
        .catch((error: unknown) => {
          options.onError?.(error);
          const empty: RedirectMap = new Map();
          if (started === generation) {
            map = empty;
            expiresAt = now() + options.retryMs;
          }
          return empty;
        })
        .finally(() => {
          pending = null;
        });
      return pending;
    },
    invalidate() {
      generation++;
      map = null;
      expiresAt = 0;
      pending = null;
    }
  };
}
