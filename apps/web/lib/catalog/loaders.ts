import { cacheLife, cacheTag } from 'next/cache';
import { z } from 'zod';
import { currentDrafts } from '../preview';
import { overlayMany, overlayOne, overlayServiceCategory } from './drafts';
import { POSTS_PAGE_SIZE } from './logic';
import { catalogTags as tags, parseSlug } from './paths';
import { dbCatalogSource } from './source';
import type {
  Author,
  CaseStudy,
  Industry,
  Post,
  PostPage,
  Service,
  ServiceCategory,
  ServiceWithCategory,
  SlugKind,
  SlugRow,
  Tag
} from './types';

/**
 * Cached catalogue reads. Every function validates its arguments before they reach a query and
 * caches under the tags publishing revalidates; in draft mode Next.js re-runs them per request and
 * the preview drafts of each entity type are laid over the published rows (lib/catalog/drafts.ts).
 */

const uuid = z.uuid();
const cleanIds = (ids: readonly string[] | undefined) =>
  (ids ?? []).filter((id) => uuid.safeParse(id).success);

/** Published rows only, without preview drafts (safe inside other cached functions). */
export async function loadServiceCategoriesLive(): Promise<ServiceCategory[]> {
  'use cache';
  cacheTag(tags.serviceCategories);
  cacheLife('max');
  return dbCatalogSource().listServiceCategories();
}

/** Published rows only, without preview drafts (safe inside other cached functions). */
export async function loadServicesLive(): Promise<Service[]> {
  'use cache';
  cacheTag(tags.services);
  cacheLife('max');
  return dbCatalogSource().listServices();
}

export async function loadService(slug: string): Promise<ServiceWithCategory | null> {
  if (!parseSlug(slug)) return null;
  const live = await loadServiceBySlug(slug);
  const drafts = await currentDrafts();
  if (!drafts.length) return live;
  const service = overlayOne('service', slug, live, drafts);
  return service
    ? overlayServiceCategory({ ...service, category: service.category ?? null }, drafts)
    : null;
}
async function loadServiceBySlug(slug: string): Promise<ServiceWithCategory | null> {
  'use cache';
  cacheTag(tags.service(slug), tags.services, tags.serviceCategories);
  cacheLife('max');
  return dbCatalogSource().getServiceBySlug(slug);
}

/** Published rows only, without preview drafts (safe inside other cached functions). */
export async function loadIndustriesLive(): Promise<Industry[]> {
  'use cache';
  cacheTag(tags.industries);
  cacheLife('max');
  return dbCatalogSource().listIndustries();
}

export async function loadIndustry(slug: string): Promise<Industry | null> {
  if (!parseSlug(slug)) return null;
  const live = await loadIndustryBySlug(slug);
  const drafts = await currentDrafts();
  return drafts.length ? overlayOne('industry', slug, live, drafts) : live;
}
async function loadIndustryBySlug(slug: string): Promise<Industry | null> {
  'use cache';
  cacheTag(tags.industry(slug), tags.industries);
  cacheLife('max');
  return dbCatalogSource().getIndustryBySlug(slug);
}

/** Case studies: by ids (order kept), by relation, or the latest; limit 1–12 (default 12). */
export async function loadCaseStudies(
  options: {
    ids?: readonly string[];
    serviceId?: string;
    industryId?: string;
    limit?: number | null;
  } = {}
): Promise<CaseStudy[]> {
  const limit = Math.min(12, Math.max(1, Math.trunc(options.limit ?? 12)));
  const ids = cleanIds(options.ids);
  const serviceId =
    options.serviceId && uuid.safeParse(options.serviceId).success ? options.serviceId : undefined;
  const industryId =
    options.industryId && uuid.safeParse(options.industryId).success
      ? options.industryId
      : undefined;
  const rows = await loadCaseStudiesCached(ids, serviceId ?? null, industryId ?? null, limit);
  const drafts = await currentDrafts();
  const unfiltered = !ids.length && !serviceId && !industryId;
  return drafts.length ? overlayMany('case_study', rows, drafts, unfiltered).slice(0, limit) : rows;
}
/** Published rows only, without preview drafts (safe inside other cached functions). */
export async function loadCaseStudiesCached(
  ids: string[],
  serviceId: string | null,
  industryId: string | null,
  limit: number
): Promise<CaseStudy[]> {
  'use cache';
  cacheTag(tags.caseStudies);
  cacheLife('max');
  return dbCatalogSource().listCaseStudies({
    ...(ids.length ? { ids } : {}),
    ...(serviceId ? { serviceId } : {}),
    ...(industryId ? { industryId } : {}),
    limit
  });
}

export async function loadCaseStudy(slug: string): Promise<CaseStudy | null> {
  if (!parseSlug(slug)) return null;
  const live = await loadCaseStudyBySlug(slug);
  const drafts = await currentDrafts();
  return drafts.length ? overlayOne('case_study', slug, live, drafts) : live;
}
async function loadCaseStudyBySlug(slug: string): Promise<CaseStudy | null> {
  'use cache';
  cacheTag(tags.caseStudy(slug), tags.caseStudies);
  cacheLife('max');
  return dbCatalogSource().getCaseStudyBySlug(slug);
}

/** One page of posts, paginated in SQL. */
export async function loadPosts(
  options: {
    page?: number;
    pageSize?: number;
    serviceId?: string;
    industryId?: string;
  } = {}
): Promise<PostPage> {
  const page = Math.min(1000, Math.max(1, Math.trunc(options.page ?? 1)));
  const pageSize = Math.min(24, Math.max(1, Math.trunc(options.pageSize ?? POSTS_PAGE_SIZE)));
  const serviceId =
    options.serviceId && uuid.safeParse(options.serviceId).success ? options.serviceId : null;
  const industryId =
    options.industryId && uuid.safeParse(options.industryId).success ? options.industryId : null;
  const result = await loadPostsCached(page, pageSize, serviceId, industryId);
  const drafts = await currentDrafts();
  return drafts.length
    ? { ...result, items: overlayMany('post', result.items, drafts, false) }
    : result;
}
/** Published rows only, without preview drafts (safe inside other cached functions). */
export async function loadPostsCached(
  page: number,
  pageSize: number,
  serviceId: string | null,
  industryId: string | null
): Promise<PostPage> {
  'use cache';
  cacheTag(tags.posts);
  cacheLife('max');
  return dbCatalogSource().listPosts({
    page,
    pageSize,
    ...(serviceId ? { serviceId } : {}),
    ...(industryId ? { industryId } : {})
  });
}

export async function loadPost(slug: string): Promise<Post | null> {
  if (!parseSlug(slug)) return null;
  const live = await loadPostBySlug(slug);
  const drafts = await currentDrafts();
  return drafts.length ? overlayOne('post', slug, live, drafts) : live;
}
async function loadPostBySlug(slug: string): Promise<Post | null> {
  'use cache';
  cacheTag(tags.post(slug), tags.posts);
  cacheLife('max');
  return dbCatalogSource().getPostBySlug(slug);
}

export async function loadAuthor(id: string | null): Promise<Author | null> {
  if (!id || !uuid.safeParse(id).success) return null;
  return loadAuthorById(id);
}
async function loadAuthorById(id: string): Promise<Author | null> {
  'use cache';
  cacheTag(tags.authors);
  cacheLife('max');
  return dbCatalogSource().getAuthorById(id);
}

/** Published rows only, without preview drafts (safe inside other cached functions). */
export async function loadTagsLive(): Promise<Tag[]> {
  'use cache';
  cacheTag(tags.tags);
  cacheLife('max');
  return dbCatalogSource().listTags();
}

const SLUG_TAG: Readonly<Record<SlugKind, string>> = {
  service: tags.services,
  industry: tags.industries,
  case_study: tags.caseStudies,
  post: tags.posts
};

/** Slugs of one type (for generateStaticParams and the sitemaps). */
export async function loadSlugs(kind: SlugKind): Promise<SlugRow[]> {
  'use cache';
  cacheTag(SLUG_TAG[kind]);
  cacheLife('max');
  return dbCatalogSource().listSlugs(kind);
}

export async function loadServiceCategories(): Promise<ServiceCategory[]> {
  const rows = await loadServiceCategoriesLive();
  const drafts = await currentDrafts();
  return drafts.length ? overlayMany('service_category', rows, drafts) : rows;
}

export async function loadServices(): Promise<Service[]> {
  const rows = await loadServicesLive();
  const drafts = await currentDrafts();
  return drafts.length ? overlayMany('service', rows, drafts) : rows;
}

export async function loadIndustries(): Promise<Industry[]> {
  const rows = await loadIndustriesLive();
  const drafts = await currentDrafts();
  return drafts.length ? overlayMany('industry', rows, drafts) : rows;
}

export async function loadTags(): Promise<Tag[]> {
  const rows = await loadTagsLive();
  const drafts = await currentDrafts();
  return drafts.length ? overlayMany('tag', rows, drafts) : rows;
}
