import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));

const pagePaths: { path: string; updated_at: string; noindex: boolean }[] = [];
const slugs: Record<string, { slug: string; updated_at: string; noindex: boolean }[]> = {};
vi.mock('@/lib/pages', () => ({
  PAGES_TAG: 'pages',
  loadPagePaths: async () => pagePaths,
  loadPage: async (path: string) =>
    path === '/about'
      ? { sections: [{ id: 'h', type: 'hero', hidden: false, data: { image: 'img-about' } }] }
      : { sections: [] }
}));
vi.mock('@/lib/catalog/loaders', () => ({
  loadSlugs: async (kind: string) => slugs[kind] ?? [],
  loadServicesLive: async () => [
    {
      slug: 'one',
      sections: [{ id: 'h', type: 'hero', hidden: false, data: { image: 'img-one' } }]
    }
  ],
  loadIndustriesLive: async () => [],
  loadCaseStudiesCached: async () => [{ slug: 'one', cover_media_id: 'img-cover', sections: [] }],
  loadPostsCached: async () => ({ items: [{ slug: 'one', cover_media_id: null }], total: 1 })
}));
vi.mock('@/lib/media', () => ({
  MEDIA_TAG: 'media',
  loadMediaMany: async (ids: (string | null)[]) =>
    Object.fromEntries(
      ids
        .filter(Boolean)
        .map((id) => [id, { src: `https://cdn.example/${id}.webp`, width: 1, height: 1, alt: '' }])
    )
}));

const { GET: indexGet } = await import('./sitemap.xml/route');
const { GET: sectionGet } = await import('./sitemaps/[name]/route');

const get = async (name: string) =>
  sectionGet(new Request(`https://www.acme.example/sitemaps/${name}`), {
    params: Promise.resolve({ name })
  });

describe('sitemaps', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.acme.example');
    pagePaths.length = 0;
    for (const key of Object.keys(slugs)) delete slugs[key];
  });

  it('/sitemap.xml indexes every child sitemap', async () => {
    const res = await indexGet();
    expect(res.headers.get('content-type')).toBe('application/xml; charset=utf-8');
    const xml = await res.text();
    for (const name of ['pages', 'services', 'industries', 'case-studies', 'posts']) {
      expect(xml).toContain(`<loc>https://www.acme.example/sitemaps/${name}.xml</loc>`);
    }
  });

  it('pages.xml always lists home and skips noindex pages', async () => {
    pagePaths.push(
      { path: '/about', updated_at: '2026-11-02T00:00:00Z', noindex: false },
      { path: '/hidden', updated_at: '2026-11-03T00:00:00Z', noindex: true }
    );
    const xml = await (await get('pages.xml')).text();
    expect(xml).toContain('<url><loc>https://www.acme.example</loc></url>');
    expect(xml).toContain(
      '<url><loc>https://www.acme.example/about</loc><lastmod>2026-11-02T00:00:00.000Z</lastmod>'
    );
    expect(xml).not.toContain('/hidden');
  });

  it.each([
    ['services.xml', 'service', '/services/'],
    ['industries.xml', 'industry', '/industries/'],
    ['case-studies.xml', 'case_study', '/case-studies/'],
    ['posts.xml', 'post', '/blog/']
  ])('%s lists indexable %s pages under %s with lastmod', async (name, kind, prefix) => {
    slugs[kind] = [
      { slug: 'one', updated_at: '2026-10-01T00:00:00Z', noindex: false },
      { slug: 'secret', updated_at: '2026-10-02T00:00:00Z', noindex: true }
    ];
    const res = await get(name);
    expect(res.status).toBe(200);
    const xml = await res.text();
    expect(xml).toContain(
      `<loc>https://www.acme.example${prefix}one</loc><lastmod>2026-10-01T00:00:00.000Z</lastmod>`
    );
    expect(xml).not.toContain('secret');
  });

  it.each(['nope.xml', 'pages', 'pages.xml.xml'])('404s for %j', async (name) => {
    expect((await get(name)).status).toBe(404);
  });
});

describe('sitemap images', () => {
  beforeEach(() => vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.acme.example'));

  it('adds the hero image of a page', async () => {
    pagePaths.splice(0, pagePaths.length, {
      path: '/about',
      updated_at: '2026-11-02T00:00:00Z',
      noindex: false
    });
    const xml = await (await get('pages.xml')).text();
    expect(xml).toContain('xmlns:image=');
    expect(xml).toContain('<image:loc>https://cdn.example/img-about.webp</image:loc>');
  });

  it('adds service hero images and case-study covers', async () => {
    slugs.service = [{ slug: 'one', updated_at: '2026-10-01T00:00:00Z', noindex: false }];
    slugs.case_study = [{ slug: 'one', updated_at: '2026-10-01T00:00:00Z', noindex: false }];
    expect(await (await get('services.xml')).text()).toContain('https://cdn.example/img-one.webp');
    expect(await (await get('case-studies.xml')).text()).toContain(
      'https://cdn.example/img-cover.webp'
    );
  });
});
