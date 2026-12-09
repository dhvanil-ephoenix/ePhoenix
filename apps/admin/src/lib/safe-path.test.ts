import { describe, expect, it } from 'vitest';
import { safeRedirectPath } from './safe-path';

describe('safeRedirectPath', () => {
  it('keeps same-site paths', () => {
    expect(safeRedirectPath('/', '/dashboard')).toBe('/');
    expect(safeRedirectPath('/dashboard/overview?tab=1#x', '/d')).toBe(
      '/dashboard/overview?tab=1#x'
    );
  });

  it.each([
    '/\\example.com',
    '/.//evil.com',
    '/a/..//evil.com',
    '/%2e//evil.com',
    '//example.com',
    '/\texample.com',
    '/\nexample.com',
    'https://example.com',
    'javascript:alert(1)',
    'example.com',
    ''
  ])('rejects %j', (p) => {
    expect(safeRedirectPath(p, '/dashboard')).toBe('/dashboard');
  });

  it('resolves dot-segments that stay on the site', () => {
    expect(safeRedirectPath('/a/../b', '/d')).toBe('/b');
  });

  it('rejects missing values', () => {
    expect(safeRedirectPath(undefined, '/dashboard')).toBe('/dashboard');
    expect(safeRedirectPath(null)).toBe('/');
  });
});
