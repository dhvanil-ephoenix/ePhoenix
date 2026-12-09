import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { imageSize } from 'image-size';
import pLimit from 'p-limit';
import { fetchWithRetry } from './fetch.ts';
import type { MediaManifestEntry, MediaRef } from './types.ts';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

/** Largest file we accept, so a bad URL can't fill the disk. */
const MAX_BYTES = 15 * 1024 * 1024;

/**
 * Local file path for a same-site asset, mirroring its URL path under `mediaDir`.
 * Returns null for other hosts and for paths that would escape `mediaDir`.
 */
export function localMediaPath(src: string, siteHost: string, mediaDir: string): string | null {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  if (url.hostname.replace(/^www\./, '') !== siteHost.replace(/^www\./, '')) return null;
  const decoded = decodeURIComponent(url.pathname);
  const target = path.resolve(mediaDir, `.${path.posix.normalize(decoded)}`);
  const root = path.resolve(mediaDir);
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) return null;
  if (!MIME_BY_EXT[path.extname(target).toLowerCase()]) return null;
  return target;
}

export interface MediaUse {
  ref: MediaRef;
  pagePath: string;
}

/**
 * Downloads every same-site image once (concurrency 3) and returns the manifest, sorted by src.
 * Files already on disk are reused, not re-downloaded.
 */
export async function downloadMedia(
  uses: MediaUse[],
  siteHost: string,
  mediaDir: string,
  log: (message: string) => void
): Promise<MediaManifestEntry[]> {
  const bySrc = new Map<string, { alt: string; usedOn: Set<string> }>();
  for (const { ref, pagePath } of uses) {
    const entry = bySrc.get(ref.src) ?? { alt: '', usedOn: new Set<string>() };
    if (!entry.alt && ref.alt) entry.alt = ref.alt;
    entry.usedOn.add(pagePath);
    bySrc.set(ref.src, entry);
  }

  const limit = pLimit(3);
  const results = await Promise.all(
    [...bySrc.entries()].map(([src, info]) =>
      limit(async (): Promise<MediaManifestEntry | null> => {
        const file = localMediaPath(src, siteHost, mediaDir);
        if (!file) return null;
        let bytes: Buffer;
        try {
          bytes = await readFile(file);
        } catch {
          const response = await fetchWithRetry(src);
          if (!response.ok) {
            log(`skip ${src}: HTTP ${response.status}`);
            return null;
          }
          const declared = Number(response.headers.get('content-length') ?? 0);
          if (declared > MAX_BYTES) {
            log(`skip ${src}: ${declared} bytes is over the limit`);
            return null;
          }
          bytes = Buffer.from(await response.arrayBuffer());
          if (bytes.byteLength > MAX_BYTES) {
            log(`skip ${src}: over the size limit`);
            return null;
          }
          await mkdir(path.dirname(file), { recursive: true });
          await writeFile(file, bytes);
        }
        let width: number | null = null;
        let height: number | null = null;
        try {
          const size = imageSize(bytes);
          width = size.width ?? null;
          height = size.height ?? null;
        } catch {
          // dimensions unknown (e.g. some SVGs)
        }
        return {
          src,
          file: path.relative(mediaDir, file).split(path.sep).join('/'),
          bytes: bytes.byteLength,
          width,
          height,
          mime: MIME_BY_EXT[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
          sha256: createHash('sha256').update(bytes).digest('hex'),
          alt: info.alt,
          usedOn: [...info.usedOn].toSorted()
        };
      })
    )
  );
  return results
    .filter((r): r is MediaManifestEntry => r !== null)
    .toSorted((a, b) => a.src.localeCompare(b.src));
}
