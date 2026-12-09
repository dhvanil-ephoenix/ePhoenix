import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as PagesModule from '@/lib/pages';
import { ogColors, ogTitle } from './og';

describe('ogColors', () => {
  it('uses the theme from site settings', () => {
    expect(
      ogColors({ primary: '#112233', secondary: '#445566', dark: '#000000', tint: '#ffffff' })
    ).toEqual({
      primary: '#112233',
      dark: '#000000',
      tint: '#ffffff'
    });
  });
  it('falls back to neutral colours for an invalid theme', () => {
    const colors = ogColors({ primary: 'red' });
    expect(Object.values(colors).every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
  });
});

describe('ogTitle', () => {
  it('collapses whitespace and shortens long titles', () => {
    expect(ogTitle('  A   title ')).toBe('A title');
    expect(ogTitle('x'.repeat(120))).toHaveLength(90);
    expect(ogTitle('x'.repeat(120)).endsWith('…')).toBe(true);
  });
});

const pages: Record<string, object> = {};
vi.mock('next/cache', () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock('next/og', () => ({
  ImageResponse: class {
    constructor(
      public element: unknown,
      public options: unknown
    ) {}
    async arrayBuffer() {
      return new Uint8Array([137, 80, 78, 71]).buffer;
    }
  }
}));
vi.mock('@/lib/pages', async (importOriginal) => ({
  ...(await importOriginal<typeof PagesModule>()),
  loadPage: async (path: string) => pages[path] ?? null
}));
vi.mock('@/lib/site-settings', () => ({
  SITE_SETTINGS_TAG: 'site-settings',
  loadSiteSettings: async () => ({ name: 'Acme Labs', tagline: 'We build.', theme: {} })
}));

describe('GET /og/[[...path]]', () => {
  beforeEach(() => {
    for (const key of Object.keys(pages)) delete pages[key];
  });

  const call = async (path?: string[]) => {
    const { GET } = await import('@/app/og/[[...path]]/route');
    return GET(new Request('https://www.acme.example/og'), { params: Promise.resolve({ path }) });
  };

  it('renders a PNG for an existing page', async () => {
    pages['/about'] = { title: 'About', seo: { title: null } };
    const res = await call(['about']);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await res.arrayBuffer())[1]).toBe(80);
  });

  it('renders the home card from settings even without a home page', async () => {
    expect((await call()).status).toBe(200);
  });

  it.each([[['missing']], [['About']], [['..', 'etc']]])('404s for %j', async (path) => {
    expect((await call(path)).status).toBe(404);
  });
});
