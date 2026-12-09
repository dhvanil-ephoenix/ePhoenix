import { z } from 'zod';

/** Internal path: lower-case letters, digits, `-` and `/`; never `//`. */
export const INTERNAL_PATH = /^\/(?!\/)[a-z0-9\-/]*$/;

const MAX_PATH = 200;
const MAX_URL = 2000;

/** True for a same-site path such as `/` or `/services/ai-consulting`. */
export function isInternalPath(value: string): boolean {
  return value.length <= MAX_PATH && INTERNAL_PATH.test(value);
}

/** True for an absolute https:// URL with a host. */
export function isHttpsUrl(value: string): boolean {
  if (value.length > MAX_URL || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.length > 0 && value.startsWith('https://');
  } catch {
    return false;
  }
}

/**
 * A link target: an internal path (max 200 characters) or an absolute
 * https:// URL. Anything else (javascript:, data:, mailto:, http://,
 * protocol-relative //host) is rejected.
 */
export const hrefSchema = z
  .string()
  .trim()
  .refine((value) => isInternalPath(value) || isHttpsUrl(value), {
    error: 'Use a site path such as /services or a full https:// link'
  });

export type Href = z.infer<typeof hrefSchema>;
