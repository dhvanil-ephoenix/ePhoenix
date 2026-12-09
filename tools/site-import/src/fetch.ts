import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

export const USER_AGENT = 'site-import/1.0 (content migration; read-only)';

export interface FetchOptions {
  retries?: number;
  timeoutMs?: number;
}

/** GET with a timeout and exponential backoff on network errors, 429 and 5xx. Never retries 4xx. */
export async function fetchWithRetry(url: string, options: FetchOptions = {}): Promise<Response> {
  const retries = options.retries ?? 3;
  const timeoutMs = options.timeoutMs ?? 30_000;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': USER_AGENT, accept: '*/*' },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`HTTP ${response.status} for ${url}`);
      } else {
        return response;
      }
    } catch (error) {
      lastError = error;
    }
    if (attempt < retries) {
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Failed to fetch ${url}`);
}

/** Reads HTML from the on-disk cache, or fetches and caches it. `refresh` bypasses the cache. */
export async function getHtml(url: string, cacheDir: string, refresh: boolean): Promise<string> {
  const key = createHash('sha256').update(url).digest('hex').slice(0, 24);
  const file = path.join(cacheDir, `${key}.html`);
  if (!refresh) {
    try {
      return await readFile(file, 'utf8');
    } catch {
      // not cached yet
    }
  }
  const response = await fetchWithRetry(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  const html = await response.text();
  await mkdir(cacheDir, { recursive: true });
  await writeFile(file, html, 'utf8');
  return html;
}

/** Page URLs from a sitemap.xml, in document order, without duplicates. */
export function parseSitemap(xml: string): string[] {
  const urls = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => (m[1] ?? '').trim());
  return [...new Set(urls.filter(Boolean))];
}
