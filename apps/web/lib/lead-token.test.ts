import { describe, expect, it, vi } from 'vitest';
import {
  checkToken,
  issueToken,
  leadFormSecret,
  MIN_FILL_MS,
  needsNewToken,
  TOKEN_MAX_AGE_SECONDS
} from './lead-token';

const SECRET = 's'.repeat(40);
const T0 = 1_800_000_000_000;

describe('lead form token', () => {
  it('accepts a token at least 3 s old', () => {
    const token = issueToken(SECRET, T0);
    expect(token).toMatch(/^\d{13}\.[a-f0-9]{64}$/);
    expect(checkToken(token, SECRET, T0 + MIN_FILL_MS)).toBe('ok');
  });

  it('rejects a form sent too fast', () => {
    expect(checkToken(issueToken(SECRET, T0), SECRET, T0 + 1500)).toBe('too-fast');
  });

  it('rejects an expired token', () => {
    expect(checkToken(issueToken(SECRET, T0), SECRET, T0 + TOKEN_MAX_AGE_SECONDS * 1000 + 1)).toBe(
      'expired'
    );
  });

  it.each([
    ['missing', undefined, 'missing'],
    ['malformed', 'abc', 'invalid'],
    ['signed with another secret', issueToken('x'.repeat(40), T0), 'invalid'],
    ['a forged timestamp', `${T0 - 60_000}.${issueToken(SECRET, T0).split('.')[1]}`, 'invalid'],
    ['from the future', issueToken(SECRET, T0 + 60_000), 'invalid']
  ])('rejects a %s token', (_label, token, result) => {
    expect(checkToken(token, SECRET, T0 + 10_000)).toBe(result);
  });

  it('is reissued only when missing, invalid or expired (not while it is too young)', () => {
    expect(needsNewToken(undefined, SECRET, T0)).toBe(true);
    expect(needsNewToken('junk', SECRET, T0)).toBe(true);
    expect(needsNewToken(issueToken(SECRET, T0), SECRET, T0 + 1000)).toBe(false);
    expect(
      needsNewToken(issueToken(SECRET, T0), SECRET, T0 + TOKEN_MAX_AGE_SECONDS * 1000 + 1)
    ).toBe(true);
  });

  it('requires a secret of at least 32 characters', () => {
    vi.stubEnv('LEAD_FORM_SECRET', 'short');
    expect(leadFormSecret()).toBeNull();
    vi.stubEnv('LEAD_FORM_SECRET', SECRET);
    expect(leadFormSecret()).toBe(SECRET);
  });
});
