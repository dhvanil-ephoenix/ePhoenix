/**
 * A same-origin path to redirect to after sign-in, or `fallback`.
 * Rejects `//host` and `/\host` (browsers treat `\` as `/`), control
 * characters and anything that resolves to another origin.
 */
export function safeRedirectPath(p: string | null | undefined, fallback = '/'): string {
  if (typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//')) return fallback;
  // oxlint-disable-next-line no-control-regex -- rejecting control characters is the point
  if (/[\\\u0000-\u001f\u007f]/.test(p)) return fallback;
  try {
    const u = new URL(p, 'http://x');
    if (u.origin !== 'http://x') return fallback;
    const out = u.pathname + u.search + u.hash;
    // Dot-segments are resolved after the checks above: "/.//evil.com" → "//evil.com".
    return out.startsWith('//') ? fallback : out;
  } catch {
    return fallback;
  }
}
