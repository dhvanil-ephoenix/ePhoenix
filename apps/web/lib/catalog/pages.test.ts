import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agentsWithCategory, author, caseStudy, industry, post } from '@/test/catalog-fixtures';

const mediaById: Record<string, { src: string; width: number; height: number; alt: string }> = {};
vi.mock('../media', () => ({
  loadMedia: async (id: string | null) => (id ? (mediaById[id] ?? null) : null)
}));
vi.mock('../seo', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const { buildMetadata, breadcrumbTrail } = await import('@ephoenix/seo');
  const settings = {
    siteName: 'Acme Labs',
    siteUrl: 'https://www.acme.example',
    titleTemplate: '%s | {name}',
    defaultDescription: 'Default',
    twitterHandle: null,
    defaultImage: null,
    indexable: true,
    language: 'en'
  };
  return {
    ...actual,
    pageMetadata: async (input: Record<string, unknown>) =>
      buildMetadata({ settings, ...(input as { path: string }) }),
    pageTrail: (segments: { name: string; path: string }[]) =>
      breadcrumbTrail(settings.siteUrl, segments)
  };
});

const pages = await import('./pages');

const site = 'https://www.acme.example';
const nodes = (graph: { '@graph': unknown }) => graph['@graph'] as Record<string, unknown>[];

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', site);
  for (const key of Object.keys(mediaById)) delete mediaById[key];
});

describe('breadcrumbs', () => {
  it('service: Home › Services › Category (#anchor) › Service', () => {
    const trail = pages.pageTrail(pages.serviceCrumbs(agentsWithCategory));
    expect(trail.map((item) => [item.name, item.path])).toEqual([
      ['Home', '/'],
      ['Services', '/services'],
      ['AI & Generative', '/services#ai-generative'],
      ['Autonomous AI Agents', '/services/autonomous-ai-agents']
    ]);
  });

  it('service without a category skips that level', () => {
    const trail = pages.pageTrail(pages.serviceCrumbs({ ...agentsWithCategory, category: null }));
    expect(trail).toHaveLength(3);
  });

  it('industry, case study and post', () => {
    expect(pages.pageTrail(pages.industryCrumbs(industry.health)).map((i) => i.path)).toEqual([
      '/',
      '/industries',
      '/industries/healthcare'
    ]);
    expect(pages.pageTrail(pages.caseStudyCrumbs(caseStudy)).map((i) => i.name)).toEqual([
      'Home',
      'Case Studies',
      'MDLink'
    ]);
    expect(pages.pageTrail(pages.postCrumbs(post)).map((i) => i.path)).toEqual([
      '/',
      '/blog',
      `/blog/${post.slug}`
    ]);
  });
});

describe('JSON-LD', () => {
  it('service: WebPage, BreadcrumbList and a Service typed by its category', () => {
    const trail = pages.pageTrail(pages.serviceCrumbs(agentsWithCategory));
    const graph = nodes(pages.serviceJsonLd(agentsWithCategory, trail));
    expect(graph.map((n) => n['@type'])).toEqual(['WebPage', 'BreadcrumbList', 'Service']);
    expect(graph[2]).toMatchObject({
      serviceType: 'AI & Generative',
      provider: { '@id': `${site}#organization` },
      url: `${site}/services/autonomous-ai-agents`
    });
  });

  it('case study: an Article by the organisation with its cover', () => {
    const trail = pages.pageTrail(pages.caseStudyCrumbs(caseStudy));
    const graph = nodes(
      pages.caseStudyJsonLd(caseStudy, trail, {
        src: 'https://cdn/c.webp',
        width: 1600,
        height: 900,
        alt: 'Cover'
      })
    );
    expect(graph[2]).toMatchObject({
      '@type': 'Article',
      headline: 'MDLink',
      author: { '@id': `${site}#organization` },
      datePublished: '2026-05-01T00:00:00Z',
      image: { url: 'https://cdn/c.webp' }
    });
  });

  it('post: a BlogPosting by a Person when the post names an author, with keywords and word count', () => {
    const trail = pages.pageTrail(pages.postCrumbs(post));
    const graph = nodes(pages.postJsonLd(post, trail, null, author, ['Agents', 'AI']));
    expect(graph[2]).toMatchObject({
      '@type': 'BlogPosting',
      author: { '@type': 'Person', name: 'Ana Example', url: 'https://www.linkedin.com/in/ana' },
      publisher: { '@id': `${site}#organization` },
      mainEntityOfPage: { '@id': `${site}/blog/${post.slug}#webpage` },
      keywords: 'Agents, AI',
      wordCount: 5,
      dateModified: '2026-10-05T00:00:00Z'
    });
  });

  it('post without an author is written by the organisation', () => {
    const graph = nodes(
      pages.postJsonLd(
        { ...post, author_id: null },
        pages.pageTrail(pages.postCrumbs(post)),
        null,
        null,
        []
      )
    );
    expect(graph[2]?.author).toEqual({ '@id': `${site}#organization` });
  });
});

describe('metadata', () => {
  it('uses the generated card when there is no uploaded image or cover', async () => {
    const meta = await pages.serviceMetadata(agentsWithCategory);
    expect(meta.title).toEqual({ absolute: 'Autonomous AI Agents | Acme Labs' });
    expect(meta.description).toBe('Agents.');
    expect(meta.openGraph?.images).toEqual([
      expect.objectContaining({
        url: `${site}/og/services/autonomous-ai-agents`,
        width: 1200,
        height: 630
      })
    ]);
  });

  it('prefers the uploaded SEO image, then the cover', async () => {
    mediaById[post.cover_media_id!] = {
      src: 'https://cdn/cover.webp',
      width: 1600,
      height: 900,
      alt: 'Cover'
    };
    const withCover = await pages.postMetadata(post);
    expect(withCover.openGraph?.images).toEqual([
      expect.objectContaining({ url: 'https://cdn/cover.webp' })
    ]);
    expect(withCover.openGraph).toMatchObject({
      type: 'article',
      publishedTime: post.published_at
    });

    const ogId = '00000000-0000-4000-8000-000000000999';
    mediaById[ogId] = { src: 'https://cdn/og.webp', width: 1200, height: 630, alt: 'OG' };
    const withUpload = await pages.postMetadata({
      ...post,
      seo: { ...post.seo, og_image_media_id: ogId }
    });
    expect(withUpload.openGraph?.images).toEqual([
      expect.objectContaining({ url: 'https://cdn/og.webp' })
    ]);
  });

  it('honours noindex and the SEO title', async () => {
    const meta = await pages.industryMetadata({
      ...industry.health,
      seo: { ...industry.health.seo, noindex: true, title: 'Care tech' }
    });
    expect(meta.robots).toMatchObject({ index: false });
    expect(meta.title).toEqual({ absolute: 'Care tech | Acme Labs' });
  });
});
