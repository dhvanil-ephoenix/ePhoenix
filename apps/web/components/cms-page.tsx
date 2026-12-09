import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { paginate, parsePageParam, POSTS_PAGE_SIZE } from '@/lib/catalog/logic';
import { loadPosts } from '@/lib/catalog/loaders';
import { uiText } from '@/lib/ui-text';
import { loadFaqs } from '@/lib/collections';
import { loadMedia } from '@/lib/media';
import { faqIdsOf, ogImagePath, webPageTypeFor } from '@/lib/page-seo';
import { getPage, type PageRecord } from '@/lib/pages';
import { pageJsonLd, pageMetadata, pageTrail } from '@/lib/seo';
import { Breadcrumbs } from './breadcrumbs';
import { HxPageTitle } from './halyard/head';
import type { SearchParamsPromise } from './blocks/catalog-blocks';
import { PageSections } from './blocks/page-sections';
import { renderableSections, type PageSection } from './blocks/sections';
import { JsonLd } from './json-ld';
import { PageReady } from './motion-kit';

function crumbs(page: PageRecord) {
  return page.path === '/' ? [] : [{ name: page.title, path: page.path }];
}

/** Social image: an uploaded image wins, otherwise the generated one for this path. */
async function socialImage(page: PageRecord) {
  const uploaded = await loadMedia(page.seo.og_image_media_id);
  if (uploaded)
    return { url: uploaded.src, width: uploaded.width, height: uploaded.height, alt: uploaded.alt };
  return {
    url: ogImagePath(page.path),
    width: 1200,
    height: 630,
    alt: page.seo.title ?? page.title
  };
}

/** True when the page holds the paginated blog listing (a posts grid without a limit). */
export function hasPostsListing(sections: readonly PageSection[]): boolean {
  return sections.some(
    (section) =>
      section.type === 'collection_grid' &&
      section.data.collection === 'posts' &&
      section.data.limit === null
  );
}

/**
 * The listing page number for metadata. Invalid (?page=abc, ?page=0) or out-of-range pages are
 * 404: generateMetadata runs before the body is sent, so crawlers get a real 404 status.
 */
async function listingPage(searchParams: SearchParamsPromise | undefined): Promise<number> {
  const page = parsePageParam((await searchParams)?.page);
  if (page === null) notFound();
  if (page > 1) {
    const { total } = await loadPosts({ page });
    if (page > paginate(total, page, POSTS_PAGE_SIZE).totalPages) notFound();
  }
  return page;
}

/**
 * generateMetadata for a CMS page; a missing page gets the not-found metadata. A page with the
 * blog listing gets a canonical per page (?page=N for N > 1) and the page number in its title.
 */
export async function cmsPageMetadata(
  path: string,
  searchParams?: SearchParamsPromise
): Promise<Metadata | null> {
  const page = await getPage(path);
  if (!page) return null;
  const sections = renderableSections(page.sections, () => {});
  const listing = hasPostsListing(sections) ? await listingPage(searchParams) : 1;
  const baseTitle = page.path === '/' ? page.seo.title : (page.seo.title ?? page.title);
  return pageMetadata({
    path: page.path,
    title: listing > 1 ? `${baseTitle ?? page.title} – ${uiText.catalog.page(listing)}` : baseTitle,
    description: page.seo.description,
    image: await socialImage(page),
    noindex: page.seo.noindex,
    query: listing > 1 ? { page: String(listing) } : undefined
  });
}

/** A page from the page builder: breadcrumbs, JSON-LD (WebPage, BreadcrumbList, FAQ) and blocks. */
export async function CmsPage({
  path,
  searchParams
}: {
  path: string;
  searchParams?: SearchParamsPromise;
}) {
  const page = await getPage(path);
  if (!page) notFound();

  const sections = renderableSections(page.sections);
  const faqs = await loadFaqs(faqIdsOf(sections));
  const startsWithHero = sections[0]?.type === 'hero';

  return (
    <main id='main' tabIndex={-1}>
      <JsonLd
        data={await pageJsonLd({
          path: page.path,
          title: page.path === '/' ? null : (page.seo.title ?? page.title),
          description: page.seo.description,
          breadcrumbs: crumbs(page),
          webPageType: webPageTypeFor(page.path, sections),
          faqs: faqs.map((faq) => ({ question: faq.question, answer: faq.answer })),
          dateModified: page.updated_at
        })}
      />
      <Breadcrumbs trail={pageTrail(crumbs(page))} />
      {startsWithHero ? null : <HxPageTitle title={page.title} />}
      <PageSections sections={sections} path={page.path} searchParams={searchParams} />
      <PageReady />
    </main>
  );
}
