import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The lead form's fill-time token: an HMAC-signed timestamp ("<ms>.<hex sig>") kept in an httpOnly
 * cookie. Pages are static (one HTML for every visitor), so the timestamp cannot be rendered into
 * the page; the proxy issues it on the first page view instead, and the server action requires
 * the form to arrive at least MIN_FILL_MS later. This works without JavaScript.
 */
export const LEAD_TOKEN_COOKIE = 'site_lf';
export const MIN_FILL_MS = 3000;
export const TOKEN_MAX_AGE_SECONDS = 24 * 60 * 60;

const MIN_SECRET_LENGTH = 32;

/** LEAD_FORM_SECRET, or null when it is missing or too short. */
export function leadFormSecret(): string | null {
  const secret = process.env.LEAD_FORM_SECRET?.trim();
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

const sign = (timestamp: string, secret: string) =>
  createHmac('sha256', secret).update(`lead-form:${timestamp}`).digest('hex');

export function issueToken(secret: string, now = Date.now()): string {
  const timestamp = String(now);
  return `${timestamp}.${sign(timestamp, secret)}`;
}

export type TokenCheck = 'ok' | 'missing' | 'invalid' | 'too-fast' | 'expired';

/** Verifies a token's signature (constant time) and its age. */
export function checkToken(
  token: string | undefined,
  secret: string,
  now = Date.now()
): TokenCheck {
  if (!token) return 'missing';
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(token);
  if (!match) return 'invalid';
  const [, timestamp = '', signature = ''] = match;
  const expected = Buffer.from(sign(timestamp, secret), 'hex');
  const given = Buffer.from(signature, 'hex');
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return 'invalid';
  const age = now - Number(timestamp);
  if (age < 0) return 'invalid';
  if (age < MIN_FILL_MS) return 'too-fast';
  if (age > TOKEN_MAX_AGE_SECONDS * 1000) return 'expired';
  return 'ok';
}

/** True when the cookie should be (re)issued: missing, malformed, forged or expired. */
export function needsNewToken(
  token: string | undefined,
  secret: string,
  now = Date.now()
): boolean {
  const result = checkToken(token, secret, now);
  return result === 'missing' || result === 'invalid' || result === 'expired';
}

export function tokenCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure,
    path: '/',
    maxAge: TOKEN_MAX_AGE_SECONDS
  };
}
