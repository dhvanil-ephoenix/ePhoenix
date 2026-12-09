import type { Section } from '@ephoenix/content';
import type { SitemapRef, SitemapUrl } from '@ephoenix/seo';
import {
  loadCaseStudiesCached,
  loadIndustriesLive,
  loadPostsCached,
  loadServicesLive,
  loadSlugs
} from './catalog/loaders';
import { caseStudyPath, catalogTags, industryPath, postPath, servicePath } from './catalog/paths';
import type { Post, SlugKind } from './catalog/types';
import { loadMediaMany, MEDIA_TAG } from './media';
import { PAGES_TAG, loadPage, loadPagePaths } from './pages';

/** The child sitemaps listed in /sitemap.xml. */
export const SITEMAP_SECTIONS = [
  'pages',
  'services',
  'industries',
  'case-studies',
  'posts'
] as const;
export type SitemapSection = (typeof SITEMAP_SECTIONS)[number];

export function isSitemapSection(value: string): value is SitemapSection {
  return (SITEMAP_SECTIONS as readonly string[]).includes(value);
}

export const sitemapPath = (section: SitemapSection) => `/sitemaps/${section}.xml`;

/** Cache tags a child sitemap depends on (publishing those revalidates it). */
export const sitemapTags: Readonly<Record<SitemapSection, readonly string[]>> = {
  pages: [PAGES_TAG, MEDIA_TAG],
  services: [catalogTags.services, MEDIA_TAG],
  industries: [catalogTags.industries, MEDIA_TAG],
  'case-studies': [catalogTags.caseStudies, MEDIA_TAG],
  posts: [catalogTags.posts, MEDIA_TAG]
};

/** The image of the first visible hero block (the page's main image), if any. */
export function heroImageId(sections: readonly Section[] | undefined): string | null {
  const hero = (sections ?? []).find((section) => section.type === 'hero' && !section.hidden);
  return hero?.type === 'hero' ? hero.data.image : null;
}

/** Turns media ids into absolute image entries; unknown ids are skipped. */
async function withImages<T extends { path: string; lastModified: string; imageId: string | null }>(
  rows: readonly T[]
): Promise<SitemapUrl[]> {
  const media = await loadMediaMany(rows.map((row) => row.imageId));
  return rows.map((row) => {
    const image = row.imageId ? media[row.imageId] : undefined;
    return {
      path: row.path,
      lastModified: row.lastModified,
      ...(image ? { images: [{ url: image.src }] } : {})
    };
  });
}

/** Published, indexable pages from the page builder (home always included), with lastmod and hero image. */
async function pageUrls(): Promise<SitemapUrl[]> {
  const pages = (await loadPagePaths()).filter((page) => !page.noindex);
  const full = await Promise.all(pages.map((page) => loadPage(page.path)));
  const urls = await withImages(
    pages.map((page, index) => ({
      path: page.path,
      lastModified: page.updated_at,
      imageId: heroImageId(full[index]?.sections)
    }))
  );
  if (!urls.some((url) => url.path === '/')) urls.unshift({ path: '/' });
  return urls;
}

/** Every published post, page by page (posts have no unpaged list). */
async function allPosts(): Promise<Post[]> {
  const first = await loadPostsCached(1, 24, null, null);
  const pages = Math.min(42, Math.ceil(first.total / 24));
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
      loadPostsCached(index + 2, 24, null, null)
    )
  );
  return [first, ...rest].flatMap((page) => page.items);
}

const DETAIL: Readonly<
  Record<
    Exclude<SitemapSection, 'pages'>,
    {
      kind: SlugKind;
      path: (slug: string) => string;
      images: () => Promise<Map<string, string | null>>;
    }
  >
> = {
  services: {
    kind: 'service',
    path: servicePath,
    images: async () =>
      new Map((await loadServicesLive()).map((s) => [s.slug, heroImageId(s.sections)]))
  },
  industries: {
    kind: 'industry',
    path: industryPath,
    images: async () =>
      new Map((await loadIndustriesLive()).map((i) => [i.slug, heroImageId(i.sections)]))
  },
  'case-studies': {
    kind: 'case_study',
    path: caseStudyPath,
    images: async () =>
      new Map(
        (await loadCaseStudiesCached([], null, null, 1000)).map((c) => [
          c.slug,
          c.cover_media_id ?? heroImageId(c.sections)
        ])
      )
  },
  posts: {
    kind: 'post',
    path: postPath,
    images: async () => new Map((await allPosts()).map((p) => [p.slug, p.cover_media_id]))
  }
};

/** Detail pages of one catalogue type: indexable only, with lastmod and their main image. */
async function detailUrls(section: Exclude<SitemapSection, 'pages'>): Promise<SitemapUrl[]> {
  const { kind, path, images } = DETAIL[section];
  const [rows, imageBySlug] = await Promise.all([loadSlugs(kind), images()]);
  return withImages(
    rows
      .filter((row) => !row.noindex)
      .map((row) => ({
        path: path(row.slug),
        lastModified: row.updated_at,
        imageId: imageBySlug.get(row.slug) ?? null
      }))
  );
}

export async function sitemapUrls(section: SitemapSection): Promise<readonly SitemapUrl[]> {
  return section === 'pages' ? pageUrls() : detailUrls(section);
}

export function sitemapRefs(): SitemapRef[] {
  return SITEMAP_SECTIONS.map((section) => ({ path: sitemapPath(section) }));
}
