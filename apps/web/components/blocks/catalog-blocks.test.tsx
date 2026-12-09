import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { author, caseStudy, cat, industry, post, service, tags } from '@/test/catalog-fixtures';
import { renderServer } from '@/test/render-server';

vi.mock('next/link', async () => ({ default: (await import('../test-mocks')).MockLink }));
vi.mock('next/image', async () => ({ default: (await import('../test-mocks')).MockImage }));
/** The media id the mock serves as a video clip. */
const CLIP_ID = '00000000-0000-4000-8000-000000000777';
vi.mock('@/lib/media', () => ({
  loadMediaMany: async (ids: (string | null)[]) =>
    Object.fromEntries(
      ids.filter(Boolean).map((id) => [
        id,
        id === CLIP_ID
          ? {
              src: `https://cdn.example/${id}.mp4`,
              width: 1280,
              height: 720,
              alt: 'Clip',
              mime: 'video/mp4'
            }
          : {
              src: `https://cdn.example/${id}.webp`,
              width: 1600,
              height: 1200,
              alt: 'Cover',
              mime: 'image/webp'
            }
      ])
    ),
  isVideo: (media: { mime?: string } | null | undefined) => !!media?.mime?.startsWith('video/')
}));
vi.mock('@/lib/collections', () => ({
  loadClients: async () => [
    { id: 'c1', name: 'MD Link Pvt. Ltd.', url: null, logo_media_id: 'logo-mdlink' },
    { id: 'c2', name: 'Someone else', url: null, logo_media_id: 'logo-other' }
  ]
}));

const state = { total: 0, posts: [] as unknown[], caseStudies: [caseStudy] as unknown[] };
const loadPosts = vi.fn<(options: unknown) => Promise<{ items: unknown[]; total: number }>>(
  async () => ({ items: state.posts, total: state.total })
);
vi.mock('@/lib/catalog/loaders', () => ({
  loadServiceCategories: async () => Object.values(cat),
  loadServices: async () => Object.values(service),
  loadIndustries: async () => Object.values(industry),
  loadCaseStudies: async () => state.caseStudies,
  loadPosts: (options: unknown) => loadPosts(options),
  loadTags: async () => tags,
  loadAuthor: async (id: string | null) => (id === author.id ? author : null)
}));

const { CaseStudiesSection, CollectionGrid } = await import('./catalog-blocks');
const { collectionGridBlockSchema, caseStudiesBlockSchema } = await import('@ephoenix/content');
const { SplitLines } = await import('../halyard/split-lines');
const { ConsultForm } = await import('../halyard/consult-form');
const { PeekFit } = await import('../halyard/peek-fit');
const { PeekLayer } = await import('../halyard/client-peek-layer');
const { Carousel } = await import('../halyard/carousel');
const { ShowcaseRow } = await import('../halyard/showcase-row');
const { VideoDialog } = await import('../halyard/video-dialog');

/** Client components (hooks) are rendered by React itself. */
const html = (node: ReactNode) =>
  renderServer(node, [
    SplitLines,
    ConsultForm,
    PeekFit,
    PeekLayer,
    Carousel,
    ShowcaseRow,
    VideoDialog
  ]);

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.acme.example');
  state.total = 0;
  state.posts = [];
  state.caseStudies = [caseStudy];
  loadPosts.mockClear();
});

const grid = (data: object) =>
  collectionGridBlockSchema.parse({
    heading: 'Heading',
    intro: null,
    groupByCategory: false,
    limit: null,
    ...data
  });

describe('collection_grid', () => {
  it('services grouped by category: an anchored signal per category in sort order, and an ItemList', async () => {
    const out = await html(
      <CollectionGrid
        data={grid({ collection: 'services', groupByCategory: true })}
        headingId='h'
        path='/services'
      />
    );
    expect(out).toContain('class="hx-signals"');
    expect(out.indexOf('id="cloud-devops"')).toBeLessThan(out.indexOf('id="ai-generative"'));
    expect(out).not.toContain('id="empty"');
    // Every category's services are links, with the count in the item's label.
    expect(out).toContain('href="/services/aws-engineering"');
    expect(out).toContain('href="/services/autonomous-ai-agents"');
    // Each service link previews its page: photo, title and summary on a card.
    expect(out).toContain('class="hx-peek"');
    expect(out).toContain('class="peek__card" aria-hidden="true"');
    expect(out).toContain(
      '<span class="peek__title">Generative AI</span><span class="peek__text">GenAI.</span>'
    );
    expect(out).toMatch(/01 · \d+ services?/);
    // On /services itself there is no link back to the category's place on /services.
    expect(out).not.toContain('href="/services#');
    expect(out).toContain('"@type":"ItemList"');
    expect(out).toContain('"@id":"https://www.acme.example/services#list-services"');
    expect(out).toContain('"url":"https://www.acme.example/services/aws-engineering"');
  });

  it('services flat with a limit', async () => {
    const out = await html(
      <CollectionGrid data={grid({ collection: 'services', limit: 2 })} headingId='h' path='/' />
    );
    expect(out.match(/href="\/services\//g)).toHaveLength(2);
    expect(out).toContain('class="hx-signals"');
  });

  it('services grouped by category away from /services link each category to its place there', async () => {
    const out = await html(
      <CollectionGrid
        data={grid({ collection: 'services', groupByCategory: true })}
        headingId='h'
        path='/'
      />
    );
    expect(out).toContain('href="/services#cloud-devops"');
    expect(out).toContain('href="/services#ai-generative"');
  });

  it('industries and case studies link to their detail pages', async () => {
    const industries = await html(
      <CollectionGrid data={grid({ collection: 'industries' })} headingId='h' path='/industries' />
    );
    expect(industries).toContain('href="/industries/healthcare"');
    const cases = await html(
      <CollectionGrid
        data={grid({ collection: 'case_studies' })}
        headingId='h'
        path='/case-studies'
      />
    );
    expect(cases).toContain('href="/case-studies/mdlink-healthcare"');
  });

  it('posts with a limit show the latest posts', async () => {
    state.posts = [post];
    const out = await html(
      <CollectionGrid data={grid({ collection: 'posts', limit: 3 })} headingId='h' path='/' />
    );
    expect(loadPosts).toHaveBeenCalledWith({ pageSize: 3 });
    expect(out).toContain(`href="/blog/${post.slug}"`);
    expect(out).toContain('6 min read');
  });

  it('posts as cards: two by two with cover, tags, author and a link to the blog', async () => {
    state.posts = [post, { ...post, id: 'p2', slug: 'second', title: 'Second', author_id: null }];
    const out = await html(
      <CollectionGrid
        data={grid({ collection: 'posts', limit: 4, design: { layout: 'cards' } })}
        headingId='h'
        path='/'
      />
    );
    expect(loadPosts).toHaveBeenCalledWith({ pageSize: 4 });
    expect(out).toContain('class="hx-postcards"');
    expect(out.match(/class="postcards__card"/g)).toHaveLength(2);
    expect(out).toContain(`href="/blog/${post.slug}" class="postcards__link"`);
    // Tags in the post's own order, and the author on the first card only.
    expect(out).toContain('<li class="m-text-4">Agents</li><li class="m-text-4">AI</li>');
    expect(out.match(/Ana Example/g)).toHaveLength(1);
    expect(out).toContain('6 min read');
    expect(out).toContain('src="https://cdn.example/');
    expect(out).toMatch(/href="\/blog"[^>]*>.*Read all insights/);
    // On the blog itself there is no link back to it.
    const onBlog = await html(
      <CollectionGrid
        data={grid({ collection: 'posts', limit: 4, design: { layout: 'cards' } })}
        headingId='h'
        path='/blog'
      />
    );
    expect(onBlog).not.toContain('Read all insights');
  });

  it('the cards layout leaves other collections as the list', async () => {
    const out = await html(
      <CollectionGrid
        data={grid({ collection: 'industries', limit: 2, design: { layout: 'cards' } })}
        headingId='h'
        path='/'
      />
    );
    expect(out).not.toContain('hx-postcards');
    expect(out).toContain('href="/industries/');
  });

  it('industries as the gallery: tall cards with icon or number, the photo on hover', async () => {
    const out = await html(
      <CollectionGrid
        data={grid({ collection: 'industries', design: { layout: 'gallery' } })}
        headingId='h'
        path='/'
      />
    );
    expect(out).toContain('class="hx-gallery"');
    expect(out).toContain('class="hx-carousel gallery__carousel"');
    expect(out.match(/class="gallery__card"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(out).toContain(`href="/industries/${industry.health.slug}" class="gallery__link"`);
    // The industry with an icon shows it; the one without shows its number.
    expect(out).toContain(
      `class="gallery__icon" src="https://cdn.example/${industry.health.icon_media_id}.webp"`
    );
    expect(out).toContain('class="m-text-4 gallery__num">02</span>');
    expect(out).toContain('View industry');
    expect(out).toContain('"@type":"ItemList"');
  });

  it('services as the gallery, and the gallery leaves articles as the list', async () => {
    const services = await html(
      <CollectionGrid
        data={grid({ collection: 'services', limit: 2, design: { layout: 'gallery' } })}
        headingId='h'
        path='/'
      />
    );
    expect(services).toContain('class="hx-gallery"');
    expect(services.match(/class="gallery__card/g)).toHaveLength(2);
    expect(services).toContain('View service');
    state.posts = [post];
    const posts = await html(
      <CollectionGrid
        data={grid({ collection: 'posts', limit: 3, design: { layout: 'gallery' } })}
        headingId='h'
        path='/'
      />
    );
    expect(posts).not.toContain('hx-gallery');
    expect(posts).toContain(`href="/blog/${post.slug}"`);
  });

  it('posts without a limit are the paginated listing with prev/next links', async () => {
    state.posts = [post];
    state.total = 30;
    const out = await html(
      <CollectionGrid
        data={grid({ collection: 'posts', limit: null })}
        headingId='h'
        path='/blog'
        searchParams={Promise.resolve({ page: '2' })}
      />
    );
    expect(loadPosts).toHaveBeenCalledWith({ page: 2 });
    expect(out).toContain('<link rel="prev" href="/blog"/>');
    expect(out).toContain('<link rel="next" href="/blog?page=3"/>');
    expect(out).toContain('Page 2 of 3');
  });

  it.each([['abc'], ['0'], ['9']])('the listing is 404 for ?page=%s', async (page) => {
    state.total = 30;
    await expect(
      html(
        <CollectionGrid
          data={grid({ collection: 'posts', limit: null })}
          headingId='h'
          path='/blog'
          searchParams={Promise.resolve({ page })}
        />
      )
    ).rejects.toMatchObject({ digest: expect.stringContaining('404') });
  });
});

describe('case_studies block', () => {
  it('renders the chosen case studies', async () => {
    const out = await html(
      <CaseStudiesSection
        data={caseStudiesBlockSchema.parse({
          heading: 'Work',
          intro: null,
          caseStudyIds: [],
          limit: 6
        })}
        headingId='h'
      />
    );
    expect(out).toContain('MDLink');
  });

  it('showcase: a row of cards, the first open, with the client logo, a link and the video button', async () => {
    state.caseStudies = [
      { ...caseStudy, video_media_id: CLIP_ID, video_url: 'https://youtu.be/dQw4w9WgXcQ' },
      { ...caseStudy, id: 'second', slug: 'second', title: 'Second', client_name: 'Unknown Co' },
      { ...caseStudy, id: 'third', slug: 'third', title: 'Third', client_name: null }
    ];
    const out = await html(
      <CaseStudiesSection
        data={caseStudiesBlockSchema.parse({
          heading: 'Work',
          intro: null,
          caseStudyIds: [],
          limit: 3,
          design: { layout: 'showcase' }
        })}
        headingId='h'
      />
    );
    expect(out).toContain('class="hx-showcase"');
    expect(out.match(/aria-expanded="(true|false)"/g)).toEqual([
      'aria-expanded="true"',
      'aria-expanded="false"',
      'aria-expanded="false"'
    ]);
    expect(out).toContain('aria-label="Second"');
    // The client is matched by name ("MDLink" and "MD Link Pvt. Ltd."), and its logo named.
    expect(out).toContain('src="https://cdn.example/logo-mdlink.webp"');
    expect(out).toContain('alt="MDLink"');
    expect(out).not.toContain('logo-other');
    // Without a logo, the closed card shows the client's name, or the title.
    expect(out).toContain('<span class="m-text-4 showcase__name">Unknown Co</span>');
    expect(out).toContain('<span class="m-text-4 showcase__name">Third</span>');
    expect(out).toContain('href="/case-studies/mdlink-healthcare"');
    expect(out.match(/Watch the video/g)).toHaveLength(1);
    // The clip is loaded only once the row is on screen, never in the server HTML.
    expect(out).not.toContain('<video');
    expect(out).not.toContain('<iframe');
  });
});
