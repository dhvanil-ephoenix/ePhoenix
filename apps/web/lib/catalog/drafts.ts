import { richTextSchema, sectionSchema } from '@ephoenix/content';
import { z } from 'zod';
import type { PreviewDraft } from '../preview';
import type {
  CaseStudy,
  Industry,
  Post,
  Service,
  ServiceCategory,
  ServiceWithCategory,
  Tag
} from './types';

/**
 * Preview drafts of the catalogue (entity_type 'service_category' | 'service' | 'industry' |
 * 'case_study' | 'post' | 'tag'; entity_key = row id; payload = the full row). Each payload is
 * validated here before it can replace published data; an invalid draft is ignored.
 */

const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(120);
const uuid = z.uuid();
const text = (max: number) => z.string().trim().min(1).max(max);
const nullableText = (max: number) => z.string().trim().max(max).nullable();
const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)));
const seo = z.object({
  title: nullableText(120),
  description: nullableText(300),
  og_image_media_id: uuid.nullable(),
  noindex: z.boolean()
});
/** Sections are kept one by one: an invalid section is dropped, the rest still previews. */
const sections = z
  .array(z.unknown())
  .max(40)
  .transform((list) =>
    list.flatMap((item) => {
      const parsed = sectionSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    })
  );
const published = { published: z.boolean().optional() };

export const catalogDraftSchemas = {
  service_category: z.object({
    slug,
    name: text(120),
    description: nullableText(400),
    sort: z.number().int(),
    ...published
  }),
  service: z.object({
    slug,
    category_id: uuid,
    title: text(160),
    summary: text(300),
    seo,
    sections,
    industry_ids: z.array(uuid).max(50),
    sort: z.number().int(),
    updated_at: isoDate.optional(),
    ...published
  }),
  industry: z.object({
    slug,
    name: text(120),
    summary: text(300),
    // Drafts saved before industries had icons have none.
    icon_media_id: uuid.nullish().transform((v) => v ?? null),
    seo,
    sections,
    sort: z.number().int(),
    updated_at: isoDate.optional(),
    ...published
  }),
  case_study: z.object({
    slug,
    title: text(160),
    client_name: nullableText(160),
    summary: text(300),
    cover_media_id: uuid.nullable(),
    video_media_id: uuid.nullish().transform((v) => v ?? null),
    video_url: z
      .string()
      .trim()
      .max(1000)
      .nullish()
      .transform((v) => v || null),
    facts: z.object({
      duration: nullableText(80),
      industry: nullableText(120),
      services: nullableText(200),
      technologies: z.array(text(60)).max(30)
    }),
    sections,
    service_ids: z.array(uuid).max(50),
    industry_ids: z.array(uuid).max(20),
    published_at: isoDate,
    seo,
    updated_at: isoDate.optional(),
    ...published
  }),
  post: z.object({
    slug,
    title: text(200),
    excerpt: text(300),
    cover_media_id: uuid.nullable(),
    author_id: uuid.nullable(),
    body: richTextSchema,
    tag_ids: z.array(uuid).max(30),
    service_ids: z.array(uuid).max(30),
    industry_ids: z.array(uuid).max(20),
    published_at: isoDate,
    seo,
    updated_at: isoDate.optional(),
    reading_minutes: z.number().int().min(1).max(240),
    ...published
  }),
  tag: z.object({ slug, name: text(60), ...published })
} as const;

export type CatalogEntityType = keyof typeof catalogDraftSchemas;

type Draftable = { id: string; updated_at?: string };

/** The validated draft row for (type, id), or for a not-yet-published row with this slug. */
function draftRow<T extends Draftable>(
  type: CatalogEntityType,
  drafts: readonly PreviewDraft[],
  match: { id?: string; slug?: string }
): { row: T; unpublished: boolean } | null {
  for (const draft of drafts) {
    if (draft.entity_type !== type) continue;
    const parsed = catalogDraftSchemas[type].safeParse(draft.payload);
    if (!parsed.success) continue;
    const data = parsed.data as { slug: string; published?: boolean; updated_at?: string };
    const matches = match.id ? draft.entity_key === match.id : data.slug === match.slug;
    if (!matches) continue;
    const { published: flag, ...rest } = data;
    return {
      row: {
        ...rest,
        id: draft.entity_key,
        updated_at: data.updated_at ?? new Date(0).toISOString()
      } as unknown as T,
      unpublished: flag === false
    };
  }
  return null;
}

/**
 * One row (detail page) with its draft applied. A live row is matched by id; a row that is not
 * published yet is matched by the slug in the URL. A draft that unpublishes the row hides it.
 */
export function overlayOne<T extends Draftable>(
  type: CatalogEntityType,
  slugValue: string,
  live: T | null,
  drafts: readonly PreviewDraft[]
): T | null {
  const draft = draftRow<T>(type, drafts, live ? { id: live.id } : { slug: slugValue });
  if (!draft) return live;
  if (draft.unpublished) return null;
  return live ? { ...live, ...draft.row } : draft.row;
}

/** A list with drafts applied: replaced in place, added at the end, or removed when unpublished. */
export function overlayMany<T extends Draftable>(
  type: CatalogEntityType,
  rows: readonly T[],
  drafts: readonly PreviewDraft[],
  /** False for filtered or paged lists: a new row may not belong in them, so only replace/remove. */
  allowAdd = true
): T[] {
  let out = [...rows];
  for (const draft of drafts) {
    if (draft.entity_type !== type) continue;
    const found = draftRow<T>(type, [draft], { id: draft.entity_key });
    if (!found) continue;
    const at = out.findIndex((row) => row.id === draft.entity_key);
    if (found.unpublished) {
      out = out.filter((row) => row.id !== draft.entity_key);
    } else if (at >= 0) {
      out[at] = { ...out[at], ...found.row } as T;
    } else if (allowAdd) {
      out.push(found.row);
    }
  }
  return out;
}

/** A service's joined category, replaced by its draft when one is previewed. */
export function overlayServiceCategory(
  service: ServiceWithCategory,
  drafts: readonly PreviewDraft[]
): ServiceWithCategory {
  if (!service.category) return service;
  const [category] = overlayMany<ServiceCategory>('service_category', [service.category], drafts);
  return { ...service, category: category ?? null };
}

export type { CaseStudy, Industry, Post, Service, ServiceCategory, Tag };
