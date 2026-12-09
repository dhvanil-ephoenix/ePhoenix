import { richTextToPlain } from '@ephoenix/content';
import {
  absoluteUrl,
  articleNode,
  breadcrumbNode,
  getSiteUrl,
  jsonLdGraph,
  serviceNode,
  webPageNode,
  type BreadcrumbItem,
  type BreadcrumbSegment,
  type Graph,
  type SeoImage,
  type Thing
} from '@ephoenix/seo';
import type { Metadata } from 'next';
import { loadMedia, type MediaImage } from '../media';
import { pageMetadata, pageTrail } from '../seo';
import { SITE_LANGUAGE } from '../site-config';
import { uiText } from '../ui-text';
import {
  CATALOG_BASE,
  categoryAnchor,
  caseStudyPath,
  industryPath,
  postPath,
  servicePath
} from './paths';
import type { Author, CaseStudy, EntitySeo, Industry, Post, ServiceWithCategory } from './types';

/** URL path of the generated social image for a catalogue page. */
export const ogPathFor = (path: string) => `/og${path}`;

const toSeoImage = (media: MediaImage | null): SeoImage | null =>
  media ? { url: media.src, width: media.width, height: media.height, alt: media.alt } : null;

/** Social image: uploaded seo image, then the cover, then the generated card. */
async function socialImage(
  seo: EntitySeo,
  path: string,
  title: string,
  coverId?: string | null
): Promise<SeoImage> {
  const uploaded = toSeoImage(await loadMedia(seo.og_image_media_id));
  if (uploaded) return uploaded;
  const cover = toSeoImage(await loadMedia(coverId ?? null));
  if (cover) return cover;
  return { url: ogPathFor(path), width: 1200, height: 630, alt: seo.title ?? title };
}

// ── Breadcrumbs ──────────────────────────────────────────────────────────

export function serviceCrumbs(service: ServiceWithCategory): BreadcrumbSegment[] {
  return [
    { name: uiText.catalog.services, path: CATALOG_BASE.service },
    ...(service.category
      ? [{ name: service.category.name, path: categoryAnchor(service.category.slug) }]
      : []),
    { name: service.title, path: servicePath(service.slug) }
  ];
}

export const industryCrumbs = (industry: Industry): BreadcrumbSegment[] => [
  { name: uiText.catalog.industries, path: CATALOG_BASE.industry },
  { name: industry.name, path: industryPath(industry.slug) }
];

export const caseStudyCrumbs = (caseStudy: CaseStudy): BreadcrumbSegment[] => [
  { name: uiText.catalog.caseStudies, path: CATALOG_BASE.case_study },
  { name: caseStudy.title, path: caseStudyPath(caseStudy.slug) }
];

export const postCrumbs = (post: Post): BreadcrumbSegment[] => [
  { name: uiText.catalog.blog, path: CATALOG_BASE.post },
  { name: post.title, path: postPath(post.slug) }
];

// ── JSON-LD ──────────────────────────────────────────────────────────────

function pageGraph(
  path: string,
  name: string,
  description: string | null,
  trail: readonly BreadcrumbItem[],
  extra: (Thing | null)[],
  dates: { published?: string | null; modified?: string | null } = {}
): Graph {
  const siteUrl = getSiteUrl();
  const url = absoluteUrl(siteUrl, path);
  return jsonLdGraph([
    webPageNode({
      siteUrl,
      url,
      name,
      description,
      language: SITE_LANGUAGE,
      hasBreadcrumb: true,
      datePublished: dates.published ?? null,
      dateModified: dates.modified ?? null
    }),
    breadcrumbNode(url, trail),
    ...extra
  ]);
}

/** WebPage + BreadcrumbList + Service (provider = the organisation, serviceType = its category). */
export function serviceJsonLd(
  service: ServiceWithCategory,
  trail: readonly BreadcrumbItem[]
): Graph {
  const path = servicePath(service.slug);
  const siteUrl = getSiteUrl();
  return pageGraph(
    path,
    service.seo.title ?? service.title,
    service.seo.description ?? service.summary,
    trail,
    [
      serviceNode({
        siteUrl,
        url: absoluteUrl(siteUrl, path),
        name: service.title,
        description: service.summary,
        serviceType: service.category?.name ?? null
      })
    ],
    { modified: service.updated_at }
  );
}

export function industryJsonLd(industry: Industry, trail: readonly BreadcrumbItem[]): Graph {
  return pageGraph(
    industryPath(industry.slug),
    industry.seo.title ?? industry.name,
    industry.seo.description ?? industry.summary,
    trail,
    [],
    { modified: industry.updated_at }
  );
}

/** WebPage + BreadcrumbList + Article (written and published by the organisation). */
export function caseStudyJsonLd(
  caseStudy: CaseStudy,
  trail: readonly BreadcrumbItem[],
  cover: MediaImage | null
): Graph {
  const path = caseStudyPath(caseStudy.slug);
  const siteUrl = getSiteUrl();
  return pageGraph(
    path,
    caseStudy.seo.title ?? caseStudy.title,
    caseStudy.seo.description ?? caseStudy.summary,
    trail,
    [
      articleNode({
        siteUrl,
        url: absoluteUrl(siteUrl, path),
        type: 'Article',
        headline: caseStudy.title,
        description: caseStudy.summary,
        image: toSeoImage(cover),
        datePublished: caseStudy.published_at,
        dateModified: caseStudy.updated_at
      })
    ],
    { published: caseStudy.published_at, modified: caseStudy.updated_at }
  );
}

/** WebPage + BreadcrumbList + BlogPosting (author Person when named, else the organisation). */
export function postJsonLd(
  post: Post,
  trail: readonly BreadcrumbItem[],
  cover: MediaImage | null,
  author: Author | null,
  tagNames: readonly string[]
): Graph {
  const path = postPath(post.slug);
  const siteUrl = getSiteUrl();
  const words = richTextToPlain(post.body).split(/\s+/).filter(Boolean).length;
  return pageGraph(
    path,
    post.seo.title ?? post.title,
    post.seo.description ?? post.excerpt,
    trail,
    [
      articleNode({
        siteUrl,
        url: absoluteUrl(siteUrl, path),
        type: 'BlogPosting',
        headline: post.title,
        description: post.excerpt,
        image: toSeoImage(cover),
        datePublished: post.published_at,
        dateModified: post.updated_at,
        author: author
          ? {
              name: author.name,
              slug: author.slug,
              url: author.same_as[0] ?? null,
              sameAs: author.same_as
            }
          : null,
        keywords: tagNames,
        wordCount: words || null
      })
    ],
    { published: post.published_at, modified: post.updated_at }
  );
}

// ── Metadata ─────────────────────────────────────────────────────────────

export async function serviceMetadata(service: ServiceWithCategory): Promise<Metadata> {
  const path = servicePath(service.slug);
  return pageMetadata({
    path,
    title: service.seo.title ?? service.title,
    description: service.seo.description ?? service.summary,
    image: await socialImage(service.seo, path, service.title),
    noindex: service.seo.noindex
  });
}

export async function industryMetadata(industry: Industry): Promise<Metadata> {
  const path = industryPath(industry.slug);
  return pageMetadata({
    path,
    title: industry.seo.title ?? industry.name,
    description: industry.seo.description ?? industry.summary,
    image: await socialImage(industry.seo, path, industry.name),
    noindex: industry.seo.noindex
  });
}

export async function caseStudyMetadata(caseStudy: CaseStudy): Promise<Metadata> {
  const path = caseStudyPath(caseStudy.slug);
  return pageMetadata({
    path,
    title: caseStudy.seo.title ?? caseStudy.title,
    description: caseStudy.seo.description ?? caseStudy.summary,
    image: await socialImage(caseStudy.seo, path, caseStudy.title, caseStudy.cover_media_id),
    noindex: caseStudy.seo.noindex
  });
}

export async function postMetadata(post: Post): Promise<Metadata> {
  const path = postPath(post.slug);
  return pageMetadata({
    path,
    title: post.seo.title ?? post.title,
    description: post.seo.description ?? post.excerpt,
    image: await socialImage(post.seo, path, post.title, post.cover_media_id),
    noindex: post.seo.noindex,
    type: 'article',
    publishedTime: post.published_at,
    modifiedTime: post.updated_at
  });
}

export { pageTrail };
