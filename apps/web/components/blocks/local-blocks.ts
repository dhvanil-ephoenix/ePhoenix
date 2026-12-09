import { headingStyleShape, itemTagShape } from '@ephoenix/content';
import { z } from 'zod';

/**
 * Local mirrors of the Phase 3 block schemas (collection_grid, case_studies) until they are added
 * to @ephoenix/content. renderableSections() prefers the shared schema as soon as a type is
 * registered there, so these mirrors stop being used without any other change.
 */

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

export const COLLECTIONS = ['services', 'industries', 'case_studies', 'posts'] as const;
export type CollectionKey = (typeof COLLECTIONS)[number];

export const collectionGridBlockSchema = z.object({
  ...headingStyleShape,
  ...itemTagShape,
  heading: nullableText(120),
  intro: nullableText(400),
  collection: z.enum(COLLECTIONS),
  /** Services only: one group per category, anchored at #<category-slug>. */
  groupByCategory: z.boolean().default(false),
  /** null: everything (posts: the paginated listing). */
  limit: z
    .number()
    .int()
    .min(1)
    .max(48)
    .nullish()
    .transform((value) => value ?? null)
});
export type CollectionGridBlock = z.infer<typeof collectionGridBlockSchema>;

export const caseStudiesBlockSchema = z.object({
  ...headingStyleShape,
  ...itemTagShape,
  heading: nullableText(120),
  intro: nullableText(400),
  /** Empty: the latest case studies. */
  caseStudyIds: z.array(z.uuid()).max(12).default([]),
  limit: z.number().int().min(1).max(12).default(6)
});
export type CaseStudiesBlock = z.infer<typeof caseStudiesBlockSchema>;

const sectionOf = <T extends string, S extends z.ZodType>(type: T, data: S) =>
  z.object({ id: z.uuid(), type: z.literal(type), hidden: z.boolean().default(false), data });

export const localSectionSchema = z.discriminatedUnion('type', [
  sectionOf('collection_grid', collectionGridBlockSchema),
  sectionOf('case_studies', caseStudiesBlockSchema)
]);
export type LocalSection = z.infer<typeof localSectionSchema>;

export const LOCAL_BLOCK_TYPES = new Set<string>(['collection_grid', 'case_studies']);
