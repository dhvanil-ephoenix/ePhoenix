import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ids } from '@/test/fixtures';

const state = { page: null as unknown, total: 30 };
vi.mock('@/lib/pages', () => ({ getPage: async () => state.page }));
vi.mock('@/lib/catalog/loaders', () => ({
  loadPosts: async () => ({ items: [], total: state.total })
}));
vi.mock('@/lib/media', () => ({ loadMedia: async () => null }));
vi.mock('@/lib/collections', () => ({ loadFaqs: async () => [] }));
vi.mock('@/lib/seo', () => ({
  pageMetadata: async (input: unknown) => input,
  pageJsonLd: async () => ({}),
  pageTrail: () => []
}));

const { cmsPageMetadata, hasPostsListing } = await import('./cms-page');
const { renderableSections } = await import('./blocks/sections');

const listingSection = {
  id: ids.s1,
  type: 'collection_grid',
  hidden: false,
  data: { heading: null, intro: null, collection: 'posts', groupByCategory: false, limit: null }
};
const blog = {
  id: ids.s2,
  path: '/blog',
  title: 'Blog',
  seo: { title: null, description: 'Posts', og_image_media_id: null, noindex: false },
  sections: [listingSection],
  updated_at: '2026-11-01T00:00:00Z'
};
const params = (page?: string) => Promise.resolve(page === undefined ? {} : { page });

beforeEach(() => {
  state.page = blog;
  state.total = 30;
});

describe('hasPostsListing', () => {
  it('is true only for a posts grid without a limit', () => {
    expect(hasPostsListing(renderableSections([listingSection], () => {}))).toBe(true);
    expect(
      hasPostsListing(
        renderableSections(
          [{ ...listingSection, data: { ...listingSection.data, limit: 3 } }],
          () => {}
        )
      )
    ).toBe(false);
  });
});

describe('cmsPageMetadata for the blog listing', () => {
  it('page 1: bare canonical and plain title', async () => {
    expect(await cmsPageMetadata('/blog', params())).toMatchObject({
      path: '/blog',
      title: 'Blog',
      query: undefined
    });
  });

  it('page 2: canonical with ?page=2 and the page number in the title', async () => {
    expect(await cmsPageMetadata('/blog', params('2'))).toMatchObject({
      title: 'Blog – Page 2',
      query: { page: '2' }
    });
  });

  it.each(['0', 'abc', '4'])('404s for ?page=%s', async (page) => {
    await expect(cmsPageMetadata('/blog', params(page))).rejects.toMatchObject({
      digest: expect.stringContaining('404')
    });
  });

  it('never reads the query on pages without the listing', async () => {
    state.page = { ...blog, path: '/about', sections: [] };
    const searchParams = { then: vi.fn<() => void>() } as unknown as Promise<
      Record<string, string>
    >;
    await cmsPageMetadata('/about', searchParams);
    expect(
      (searchParams as unknown as { then: ReturnType<typeof vi.fn> }).then
    ).not.toHaveBeenCalled();
  });
});
