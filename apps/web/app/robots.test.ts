import { describe, expect, it, vi } from 'vitest';
import robots from './robots';

describe('robots.txt', () => {
  it('disallows everything outside production', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ENV', 'preview');
    expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
  });

  it('disallows everything when the variable is missing or mistyped', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ENV', 'Production');
    expect(robots().rules).toEqual({ userAgent: '*', disallow: '/' });
  });

  it('allows crawling and lists the sitemap index in production', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.acme.example');
    expect(robots()).toEqual({
      rules: { userAgent: '*', allow: '/', disallow: ['/api/'] },
      sitemap: 'https://www.acme.example/sitemap.xml',
      host: 'https://www.acme.example'
    });
  });
});
