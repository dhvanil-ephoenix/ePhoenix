import { createHash } from 'node:crypto';

/** Namespace for importer ids (a fixed random UUID). */
const NAMESPACE = '8c0f7d1e-5b2a-4f4e-9a59-1d2f6e7c3b10';

function uuidBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ''), 'hex');
}

/**
 * RFC 4122 version-5 UUID for `name`. The same input always gives the same id, so re-running the
 * import updates rows instead of duplicating them.
 */
export function stableId(kind: string, name: string): string {
  const hash = createHash('sha1')
    .update(uuidBytes(NAMESPACE))
    .update(`${kind}:${name.trim().toLowerCase()}`, 'utf8')
    .digest();
  const bytes = hash.subarray(0, 16);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Storage object path for an imported file: lower case, only [a-z0-9/_.-], under `import/`. */
export function storagePath(file: string): string {
  const clean = file
    .toLowerCase()
    .replace(/\\/g, '/')
    .replace(/[^a-z0-9/_.-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/\/{2,}/g, '/')
    .replace(/^[/.-]+/, '');
  return `import/${clean}`;
}
