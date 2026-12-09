import { z } from 'zod';
import type { CaseStudy, Industry, Post, Service, ServiceCategory } from './types';

/** Services grouped under their categories, both in sort order; empty categories are dropped. */
export function groupServicesByCategory(
  categories: readonly ServiceCategory[],
  services: readonly Service[]
): { category: ServiceCategory; services: Service[] }[] {
  const bySort = <T extends { sort: number }>(a: T, b: T) => a.sort - b.sort;
  return [...categories]
    .sort(bySort)
    .map((category) => ({
      category,
      services: services.filter((service) => service.category_id === category.id).sort(bySort)
    }))
    .filter((group) => group.services.length > 0);
}

/** Rows whose id is in `ids`, in the order of `ids`. */
export function pickInOrder<T extends { id: string }>(
  rows: readonly T[],
  ids: readonly string[]
): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
}

/** Industries a service lists. */
export function industriesOfService(service: Service, industries: readonly Industry[]): Industry[] {
  return pickInOrder(industries, service.industry_ids);
}

/** Services that list an industry, in their sort order. */
export function servicesOfIndustry(industry: Industry, services: readonly Service[]): Service[] {
  return services
    .filter((service) => service.industry_ids.includes(industry.id))
    .sort((a, b) => a.sort - b.sort);
}

/** Services and industries a case study links to, in the order it lists them. */
export function relationsOfCaseStudy(
  caseStudy: CaseStudy,
  services: readonly Service[],
  industries: readonly Industry[]
): { services: Service[]; industries: Industry[] } {
  return {
    services: pickInOrder(services, caseStudy.service_ids),
    industries: pickInOrder(industries, caseStudy.industry_ids)
  };
}

/** Services a post links to. */
export function servicesOfPost(post: Post, services: readonly Service[]): Service[] {
  return pickInOrder(services, post.service_ids);
}

/** Blog page size (the contract allows up to 24). */
export const POSTS_PAGE_SIZE = 12;

const pageParamSchema = z.coerce.number().int().min(1).max(1000);

/**
 * The listing page from ?page=N. Missing means page 1; anything that is not a whole number from
 * 1 to 1000 (or an array) is invalid and returns null, so the route can 404 instead of serving
 * duplicate content under junk URLs.
 */
export function parsePageParam(raw: string | string[] | undefined): number | null {
  if (raw === undefined) return 1;
  if (Array.isArray(raw) || !/^\d+$/.test(raw)) return null;
  const parsed = pageParamSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export interface Pagination {
  page: number;
  totalPages: number;
  prev: number | null;
  next: number | null;
}

/** Page numbers for a listing; totalPages is at least 1 so an empty listing still has page 1. */
export function paginate(total: number, page: number, pageSize: number): Pagination {
  const totalPages = Math.max(1, Math.ceil(Math.max(0, total) / pageSize));
  return {
    page,
    totalPages,
    prev: page > 1 ? Math.min(page - 1, totalPages) : null,
    next: page < totalPages ? page + 1 : null
  };
}

/** URL of a listing page: page 1 is the bare path (one canonical), others carry ?page=N. */
export function pageHref(path: string, page: number): string {
  return page <= 1 ? path : `${path}?page=${page}`;
}

/** Display date (UTC, so server and tests agree), e.g. "11 November 2026". */
export function formatDate(iso: string, locale = 'en-GB'): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(date);
}
