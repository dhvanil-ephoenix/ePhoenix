import { z } from 'zod';
import { sectionsSchema } from './blocks';

/** `/` or lower-case segments: `/about`, `/services/ai-consulting`. */
export const PAGE_PATH = /^\/$|^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/;

export const pagePathSchema = z
  .string()
  .trim()
  .max(200, 'The path must be 200 characters or fewer')
  .regex(PAGE_PATH, 'Use / or lower-case words joined by - and /, e.g. /about or /services/cloud');

export const pageSeoSchema = z.object({
  title: z
    .string()
    .trim()
    .max(70, 'The search title must be 70 characters or fewer')
    .nullish()
    .transform((v) => v || null),
  description: z
    .string()
    .trim()
    .max(300, 'The description must be 300 characters or fewer')
    .nullish()
    .transform((v) => v || null),
  og_image_media_id: z
    .uuid()
    .nullish()
    .transform((v) => v ?? null),
  noindex: z.boolean().default(false)
});
export type PageSeo = z.infer<typeof pageSeoSchema>;

/**
 * A page draft as save_draft('page', <page id>, …) stores it. The page id is
 * the queue's entity key (a uuid; the caller may choose it for a new page).
 */
export const pageDraftSchema = z.object({
  path: pagePathSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(120, 'Title must be 120 characters or fewer'),
  seo: pageSeoSchema,
  sections: sectionsSchema
});
export type PageDraft = z.infer<typeof pageDraftSchema>;

/** Cache tag of a page path: '/' → 'page:home', '/a/b' → 'page:a:b'. */
export function pageTag(path: string): string {
  return path === '/' ? 'page:home' : `page:${path.slice(1).replaceAll('/', ':')}`;
}
