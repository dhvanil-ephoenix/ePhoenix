import { z } from 'zod';
import type { SlugKind } from './types';

/** Live URL prefixes of each catalogue type (kept exactly as on the current site). */
export const CATALOG_BASE: Readonly<Record<SlugKind, string>> = {
  service: '/services',
  industry: '/industries',
  case_study: '/case-studies',
  post: '/blog'
};

export const servicePath = (slug: string) => `${CATALOG_BASE.service}/${slug}`;
export const industryPath = (slug: string) => `${CATALOG_BASE.industry}/${slug}`;
export const caseStudyPath = (slug: string) => `${CATALOG_BASE.case_study}/${slug}`;
export const postPath = (slug: string) => `${CATALOG_BASE.post}/${slug}`;
export const categoryAnchor = (slug: string) => `${CATALOG_BASE.service}#${slug}`;

/** A slug from the URL: lower-case words joined by '-', at most 120 characters. */
export const slugSchema = z
  .string()
  .max(120)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export function parseSlug(value: unknown): string | null {
  const parsed = slugSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Cache tags, matching what publishing revalidates. */
export const catalogTags = {
  serviceCategories: 'service-categories',
  services: 'services',
  service: (slug: string) => `service:${slug}`,
  industries: 'industries',
  industry: (slug: string) => `industry:${slug}`,
  caseStudies: 'case-studies',
  caseStudy: (slug: string) => `case-study:${slug}`,
  posts: 'posts',
  post: (slug: string) => `post:${slug}`,
  tags: 'tags',
  authors: 'authors'
} as const;

/**
 * With Cache Components, generateStaticParams must return at least one entry or the build fails.
 * When a type has nothing published yet, this placeholder (never a valid slug, so it renders the
 * 404 page) keeps the route buildable.
 */
export const PLACEHOLDER_SLUG = '-';

export function staticSlugParams(rows: readonly { slug: string }[]): { slug: string }[] {
  const params = rows.map((row) => ({ slug: row.slug }));
  return params.length ? params : [{ slug: PLACEHOLDER_SLUG }];
}
