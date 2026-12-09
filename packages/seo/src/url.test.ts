import { describe, expect, it, vi } from 'vitest';
import { absoluteAssetUrl, absoluteUrl, getSiteUrl, normalizePath, parseSiteUrl } from './url';

describe('normalizePath', () => {
  it.each([
    ['/', '/'],
    ['', '/'],
    ['about', '/about'],
    ['/About/', '/about'],
    ['/services//AI-Consulting///', '/services/ai-consulting'],
    ['/blog?page=2#top', '/blog'],
    ['//evil.example/path', '/evil.example/path'],
    ['/a/b/', '/a/b']
  ])('%j → %j', (input, expected) => {
    expect(normalizePath(input)).toBe(expected);
  });
});

describe('parseSiteUrl', () => {
  it('accepts a bare origin and drops the trailing slash', () => {
    expect(parseSiteUrl('https://www.example.com/')).toBe('https://www.example.com');
    expect(parseSiteUrl('http://localhost:3101')).toBe('http://localhost:3101');
  });

  it.each([
    '',
    'www.example.com',
    'ftp://example.com',
    'https://example.com/path',
    'https://example.com/?q=1',
    undefined
  ])('rejects %j', (value) => {
    expect(() => parseSiteUrl(value)).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });

  it('reads NEXT_PUBLIC_SITE_URL in getSiteUrl', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.example.com');
    expect(getSiteUrl()).toBe('https://www.example.com');
  });
});

describe('absoluteUrl', () => {
  const site = 'https://www.example.com';
  it('uses the bare origin for the root', () => expect(absoluteUrl(site, '/')).toBe(site));
  it('normalises the path', () =>
    expect(absoluteUrl(site, '/Services/AI/')).toBe('https://www.example.com/services/ai'));
});

describe('absoluteAssetUrl', () => {
  const site = 'https://www.example.com';
  it('keeps absolute URLs', () =>
    expect(absoluteAssetUrl(site, 'https://cdn.example.com/a.png')).toBe(
      'https://cdn.example.com/a.png'
    ));
  it('resolves paths against the origin', () =>
    expect(absoluteAssetUrl(site, '/og.png')).toBe('https://www.example.com/og.png'));
});
