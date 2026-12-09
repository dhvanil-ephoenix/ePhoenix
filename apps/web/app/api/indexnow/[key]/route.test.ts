import { describe, expect, it, vi } from 'vitest';

const KEY = '0123456789abcdef0123456789abcdef';
const seo: { indexnow_key?: unknown } = {};
vi.mock('next/cache', () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock('@/lib/site-settings', () => ({
  SITE_SETTINGS_TAG: 'site-settings',
  loadSiteSettings: async () => ({ seo })
}));

const { GET } = await import('./route');
const call = (key: string) =>
  GET(new Request(`https://x/${key}.txt`), { params: Promise.resolve({ key }) });

describe('IndexNow key file', () => {
  it('serves the configured key as text', async () => {
    seo.indexnow_key = KEY;
    const res = await call(KEY);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(await res.text()).toBe(KEY);
  });

  it('404s for any other key', async () => {
    seo.indexnow_key = KEY;
    expect((await call('f'.repeat(32))).status).toBe(404);
  });

  it('404s when the stored key is not 32 lower-case hex', async () => {
    seo.indexnow_key = KEY.toUpperCase();
    expect((await call(KEY.toUpperCase())).status).toBe(404);
    seo.indexnow_key = undefined;
    expect((await call(KEY)).status).toBe(404);
  });
});
