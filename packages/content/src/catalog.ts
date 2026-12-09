import { z } from 'zod';
import { sectionsSchema } from './blocks';
import { embedSource } from './custom';
import type { FieldDef } from './fields';
import { pageSeoSchema } from './page';
import { richTextSchema } from './richtext';

/*
 * Catalogue entities (service categories, services, industries, case
 * studies, posts, tags) as save_draft stores them: the row's columns without
 * id and timestamps. The row id is the queue's entity key (a uuid the caller
 * may choose); a payload `id` must equal it.
 */

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const slug = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `The slug must be ${max} characters or fewer`)
    .regex(SLUG, 'Use lower-case words joined by -, e.g. cloud-consulting');

const text = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);

const nullableText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .nullish()
    .transform((v) => v || null);

const nullableUuid = z
  .union([z.uuid(), z.literal('')])
  .nullish()
  .transform((v) => v || null);

const ids = (label: string) =>
  z
    .array(z.uuid())
    .max(20, `${label}: at most 20`)
    .refine((list) => new Set(list).size === list.length, `${label} lists an item twice`)
    .default([]);

const sort = z.number().int().min(-100000).max(100000).default(0);
const published = z.boolean().default(true);

export const serviceCategorySchema = z.object({
  slug: slug(100),
  name: text(120, 'Name'),
  description: nullableText(400, 'Description'),
  sort,
  published
});

export const tagSchema = z.object({ slug: slug(60), name: text(60, 'Name'), published });

export const serviceSchema = z.object({
  slug: slug(100),
  category_id: z.uuid('Choose a category'),
  title: text(120, 'Title'),
  summary: text(300, 'Summary'),
  seo: pageSeoSchema,
  sections: sectionsSchema.default([]),
  industry_ids: ids('Industries'),
  sort,
  published
});

export const industrySchema = z.object({
  slug: slug(100),
  name: text(120, 'Name'),
  summary: text(300, 'Summary'),
  icon_media_id: nullableUuid,
  seo: pageSeoSchema,
  sections: sectionsSchema.default([]),
  sort,
  published
});

export const caseStudyFactsSchema = z.object({
  duration: nullableText(80, 'Duration'),
  industry: nullableText(120, 'Industry'),
  services: nullableText(200, 'Services'),
  technologies: z.array(text(60, 'Technology')).max(30, 'At most 30 technologies').default([])
});

/** An empty date field (null or '') means "now": the database sets it when publishing. */
const isoDate = z
  .union([
    z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}/, 'Use a date such as 2026-01-31'),
    z.literal('')
  ])
  .nullish()
  .transform((v) => v || null);

/** An optional YouTube or Vimeo link ('' and null mean none). */
const nullableVideoUrl = z
  .string()
  .trim()
  .max(1000, 'Video link must be 1000 characters or fewer')
  .refine((url) => !url || embedSource(url, 'video') !== null, 'Paste a YouTube or Vimeo link')
  .nullish()
  .transform((v) => v || null);

export const caseStudySchema = z.object({
  slug: slug(100),
  title: text(160, 'Title'),
  client_name: nullableText(120, 'Client'),
  summary: text(300, 'Summary'),
  cover_media_id: nullableUuid,
  video_media_id: nullableUuid,
  video_url: nullableVideoUrl,
  facts: caseStudyFactsSchema,
  sections: sectionsSchema.default([]),
  service_ids: ids('Services'),
  industry_ids: ids('Industries'),
  published_at: isoDate,
  seo: pageSeoSchema,
  published
});

export const postSchema = z.object({
  slug: slug(120),
  title: text(160, 'Title'),
  excerpt: text(300, 'Excerpt'),
  cover_media_id: nullableUuid,
  /** null = published as the organisation. */
  author_id: nullableUuid,
  body: richTextSchema,
  tag_ids: ids('Tags'),
  service_ids: ids('Services'),
  industry_ids: ids('Industries'),
  published_at: isoDate,
  seo: pageSeoSchema,
  published
});

const SLUG_HELP =
  'The address of the page. Changing it later keeps the old address working: it redirects automatically.';

const seoFields: FieldDef = {
  name: 'seo',
  label: 'Search and sharing',
  type: 'group',
  fields: [
    {
      name: 'title',
      label: 'Search title',
      type: 'text',
      max: 70,
      description: 'Leave empty to use the title.'
    },
    { name: 'description', label: 'Search description', type: 'textarea', max: 300 },
    { name: 'og_image_media_id', label: 'Share image', type: 'media', half: true },
    { name: 'noindex', label: 'Hide from search engines', type: 'toggle', half: true }
  ]
};

const orderFields: FieldDef[] = [
  {
    name: 'sort',
    label: 'Order',
    type: 'number',
    integer: true,
    required: true,
    default: 0,
    half: true
  },
  { name: 'published', label: 'Visible on the site', type: 'toggle', default: true, half: true }
];

export interface CatalogDef {
  label: string;
  singular: string;
  table: string;
  titleField: string;
  schema: z.ZodType;
  fields: FieldDef[];
  /** Has page-builder sections (edited like a page). */
  sections: boolean;
  /** Public URL prefix of a detail page, or null when there is none. */
  pathPrefix: string | null;
}

/**
 * A section template: one section, saved under a name, to add to pages as a copy or to share (a
 * shared_section shows it live). It cannot hold a shared section itself, so nothing nests.
 */
export const sectionTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(80, 'The name must be 80 characters or fewer'),
  sections: sectionsSchema
    .refine((list) => list.length === 1, 'A template holds exactly one section')
    .refine(
      (list) => list.every((section) => section.type !== 'shared_section'),
      'A template cannot hold a shared section'
    )
});
export type SectionTemplate = z.infer<typeof sectionTemplateSchema>;

/** Catalogue entity types with their schema and admin form. */
export const catalog = {
  service_category: {
    label: 'Service categories',
    singular: 'category',
    table: 'service_categories',
    titleField: 'name',
    schema: serviceCategorySchema,
    sections: false,
    pathPrefix: null,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true, max: 120, half: true },
      { name: 'slug', label: 'Slug', type: 'text', required: true, max: 100, half: true },
      { name: 'description', label: 'Description', type: 'textarea', max: 400 },
      ...orderFields
    ]
  },
  service: {
    label: 'Services',
    singular: 'service',
    table: 'services',
    titleField: 'title',
    schema: serviceSchema,
    sections: true,
    pathPrefix: '/services/',
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, max: 120, half: true },
      {
        name: 'slug',
        label: 'Slug',
        type: 'text',
        required: true,
        max: 100,
        half: true,
        description: SLUG_HELP
      },
      {
        name: 'category_id',
        label: 'Category',
        type: 'ref',
        collection: 'service_categories',
        required: true,
        half: true
      },
      {
        name: 'industry_ids',
        label: 'Industries',
        type: 'refs',
        collection: 'industries',
        maxItems: 20,
        half: true
      },
      { name: 'summary', label: 'Summary', type: 'textarea', required: true, max: 300 },
      seoFields,
      ...orderFields
    ]
  },
  industry: {
    label: 'Industries',
    singular: 'industry',
    table: 'industries',
    titleField: 'name',
    schema: industrySchema,
    sections: true,
    pathPrefix: '/industries/',
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true, max: 120, half: true },
      {
        name: 'slug',
        label: 'Slug',
        type: 'text',
        required: true,
        max: 100,
        half: true,
        description: SLUG_HELP
      },
      { name: 'summary', label: 'Summary', type: 'textarea', required: true, max: 300 },
      {
        name: 'icon_media_id',
        label: 'Icon',
        type: 'media',
        description: 'A small square mark, shown on the industries gallery.'
      },
      seoFields,
      ...orderFields
    ]
  },
  case_study: {
    label: 'Case studies',
    singular: 'case study',
    table: 'case_studies',
    titleField: 'title',
    schema: caseStudySchema,
    sections: true,
    pathPrefix: '/case-studies/',
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, max: 160, half: true },
      {
        name: 'slug',
        label: 'Slug',
        type: 'text',
        required: true,
        max: 100,
        half: true,
        description: SLUG_HELP
      },
      { name: 'client_name', label: 'Client', type: 'text', max: 120, half: true },
      { name: 'published_at', label: 'Date', type: 'date', half: true },
      { name: 'summary', label: 'Summary', type: 'textarea', required: true, max: 300 },
      { name: 'cover_media_id', label: 'Cover image', type: 'media' },
      {
        name: 'video_media_id',
        label: 'Short video',
        type: 'media',
        accept: 'video',
        half: true,
        description:
          'Plays muted, on a loop, on the open card of the Showcase layout. Keep it short: under 15 seconds and 8 MB, no sound.'
      },
      {
        name: 'video_url',
        label: 'Full video link',
        type: 'text',
        max: 1000,
        half: true,
        placeholder: 'https://www.youtube.com/watch?v=…',
        description:
          'A YouTube or Vimeo link. The Showcase layout adds a "Watch the video" button that opens it.'
      },
      {
        name: 'facts',
        label: 'Facts',
        type: 'group',
        fields: [
          {
            name: 'duration',
            label: 'Duration',
            type: 'text',
            max: 80,
            half: true,
            placeholder: '12 weeks'
          },
          { name: 'industry', label: 'Industry', type: 'text', max: 120, half: true },
          { name: 'services', label: 'Services', type: 'text', max: 200 },
          { name: 'technologies', label: 'Technologies', type: 'tags', max: 60, maxItems: 30 }
        ]
      },
      {
        name: 'service_ids',
        label: 'Related services',
        type: 'refs',
        collection: 'services',
        maxItems: 20,
        half: true
      },
      {
        name: 'industry_ids',
        label: 'Related industries',
        type: 'refs',
        collection: 'industries',
        maxItems: 20,
        half: true
      },
      seoFields,
      { name: 'published', label: 'Visible on the site', type: 'toggle', default: true }
    ]
  },
  post: {
    label: 'Blog posts',
    singular: 'post',
    table: 'posts',
    titleField: 'title',
    schema: postSchema,
    sections: false,
    pathPrefix: '/blog/',
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, max: 160, half: true },
      {
        name: 'slug',
        label: 'Slug',
        type: 'text',
        required: true,
        max: 120,
        half: true,
        description: SLUG_HELP
      },
      {
        name: 'author_id',
        label: 'Author',
        type: 'ref',
        collection: 'authors',
        emptyLabel: 'The organisation',
        half: true,
        description: 'Leave as the organisation until a person is added under Authors.'
      },
      { name: 'published_at', label: 'Publish date', type: 'date', half: true },
      { name: 'excerpt', label: 'Excerpt', type: 'textarea', required: true, max: 300 },
      { name: 'cover_media_id', label: 'Cover image', type: 'media' },
      { name: 'body', label: 'Article', type: 'richtext', required: true },
      { name: 'tag_ids', label: 'Tags', type: 'refs', collection: 'tags', maxItems: 20 },
      {
        name: 'service_ids',
        label: 'Related services',
        type: 'refs',
        collection: 'services',
        maxItems: 20,
        half: true
      },
      {
        name: 'industry_ids',
        label: 'Related industries',
        type: 'refs',
        collection: 'industries',
        maxItems: 20,
        half: true
      },
      seoFields,
      { name: 'published', label: 'Visible on the site', type: 'toggle', default: true }
    ]
  },
  tag: {
    label: 'Tags',
    singular: 'tag',
    table: 'tags',
    titleField: 'name',
    schema: tagSchema,
    sections: false,
    pathPrefix: null,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true, max: 60, half: true },
      { name: 'slug', label: 'Slug', type: 'text', required: true, max: 60, half: true },
      { name: 'published', label: 'Visible on the site', type: 'toggle', default: true }
    ]
  },
  section_template: {
    label: 'Section templates',
    singular: 'template',
    table: 'section_templates',
    titleField: 'name',
    schema: sectionTemplateSchema,
    sections: true,
    pathPrefix: null,
    fields: [
      {
        name: 'name',
        label: 'Name',
        type: 'text',
        required: true,
        max: 80,
        description: 'Shown when adding a section to a page. Holds one section.'
      }
    ]
  }
} as const satisfies Record<string, CatalogDef>;

export type CatalogType = keyof typeof catalog;
export const CATALOG_TYPES = Object.keys(catalog) as CatalogType[];
export const isCatalogType = (value: string): value is CatalogType => Object.hasOwn(catalog, value);

/** Public path of a catalogue row, or null when the type has no detail page. */
export function catalogPath(type: CatalogType, slugValue: string): string | null {
  const prefix: string | null = catalog[type].pathPrefix;
  return prefix ? `${prefix}${slugValue}` : null;
}
