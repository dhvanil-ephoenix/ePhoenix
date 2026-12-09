import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildRedirectMap, type RedirectMap } from '@/lib/redirects';

const store = { get: vi.fn<() => Promise<RedirectMap>>(), invalidate: vi.fn<() => void>() };
vi.mock('@/lib/redirect-store', () => ({ redirectStore: () => store }));

const { proxy, config } = await import('./proxy');

const request = (path: string, method = 'GET') =>
  new NextRequest(new URL(path, 'https://www.acme.example'), { method });

describe('proxy', () => {
  beforeEach(() => {
    store.get.mockResolvedValue(
      buildRedirectMap([
        { source_path: '/old-page', target_path: '/new-page', status: 301 },
        { source_path: '/moved', target_path: '/there', status: 308 }
      ])
    );
  });

  it('passes canonical paths through', async () => {
    const res = await proxy(request('/new-page'));
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });

  it('301s a stored redirect and keeps the query string', async () => {
    const res = await proxy(request('/old-page?utm_source=x'));
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('https://www.acme.example/new-page?utm_source=x');
  });

  it('uses 308 when the redirect says so', async () => {
    const res = await proxy(request('/moved'));
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('https://www.acme.example/there');
  });

  it('308s a trailing slash and upper case to the canonical path', async () => {
    const res = await proxy(request('/Contact/'));
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('https://www.acme.example/contact');
  });

  it('combines canonicalisation and a redirect into one hop', async () => {
    const res = await proxy(request('/Old-Page/'));
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('https://www.acme.example/new-page');
  });

  it('leaves non-GET requests alone', async () => {
    const res = await proxy(request('/Old-Page/', 'POST'));
    expect(res.headers.get('location')).toBeNull();
    expect(store.get).not.toHaveBeenCalled();
  });

  it('matches pages but not internals, API routes or files', () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    for (const path of ['/', '/about', '/Services/AI/', '/old-page'])
      expect(matcher.test(path)).toBe(true);
    for (const path of [
      '/_next/static/x.js',
      '/api/revalidate',
      '/robots.txt',
      '/sitemap.xml',
      '/sitemaps/pages.xml',
      '/favicon.ico',
      '/logo.png'
    ]) {
      expect(matcher.test(path)).toBe(false);
    }
  });
});

describe('proxy: lead form token and IndexNow', () => {
  const SECRET = 'k'.repeat(40);

  it('sets the fill-time cookie on a page view without one', async () => {
    vi.stubEnv('LEAD_FORM_SECRET', SECRET);
    const res = await proxy(request('/contact'));
    expect(res.headers.get('set-cookie')).toMatch(/site_lf=\d{13}\.[a-f0-9]{64}.*HttpOnly/i);
  });

  it('keeps a valid cookie', async () => {
    vi.stubEnv('LEAD_FORM_SECRET', SECRET);
    const { issueToken } = await import('@/lib/lead-token');
    const req = request('/contact');
    req.cookies.set('site_lf', issueToken(SECRET));
    expect((await proxy(req)).headers.get('set-cookie')).toBeNull();
  });

  it('sets nothing without a secret', async () => {
    vi.stubEnv('LEAD_FORM_SECRET', '');
    expect((await proxy(request('/contact'))).headers.get('set-cookie')).toBeNull();
  });

  it('rewrites /<32 hex>.txt to the IndexNow key route', async () => {
    const key = 'a'.repeat(32);
    const res = await proxy(request(`/${key}.txt`));
    expect(res.headers.get('x-middleware-rewrite')).toBe(
      `https://www.acme.example/api/indexnow/${key}`
    );
  });

  it('matches IndexNow key files but not other text files', () => {
    const keyMatcher = new RegExp(`^${config.matcher[1]}$`);
    expect(keyMatcher.test(`/${'0'.repeat(32)}.txt`)).toBe(true);
    expect(keyMatcher.test('/llms.txt')).toBe(false);
    expect(new RegExp(`^${config.matcher[0]}$`).test('/llms.txt')).toBe(false);
  });
});
