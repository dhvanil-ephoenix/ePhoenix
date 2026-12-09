import { z } from 'zod';
import type { FieldDef } from './fields';
import { isHttpsUrl } from './href';

/*
 * Shared collections. Each payload is exactly its table's columns without
 * `id` (the row id is the publish queue's entity key, a uuid the caller may
 * choose for a new row) and without `updated_at`.
 */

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

const httpsUrl = z.string().trim().refine(isHttpsUrl, 'Use a full https:// link');

const nullableHttps = z
  .union([httpsUrl, z.literal('')])
  .nullish()
  .transform((v) => v || null);

const nullableMedia = z
  .uuid()
  .nullish()
  .transform((v) => v ?? null);

const sort = z.number().int().min(-100000).max(100000).default(0);
const published = z.boolean().default(true);

export const testimonialSchema = z.object({
  quote: text(1000, 'Quote'),
  author: text(120, 'Author'),
  role: nullableText(120, 'Role'),
  company: nullableText(120, 'Company'),
  avatar_media_id: nullableMedia,
  rating: z
    .number()
    .int()
    .min(1)
    .max(5)
    .nullish()
    .transform((v) => v ?? null),
  sort,
  published
});
export type Testimonial = z.infer<typeof testimonialSchema>;

export const faqSchema = z.object({
  question: text(200, 'Question'),
  /** Plain text. */
  answer: text(1500, 'Answer'),
  sort,
  published
});
export type Faq = z.infer<typeof faqSchema>;

export const clientSchema = z.object({
  name: text(120, 'Name'),
  logo_media_id: z.uuid('Choose a logo'),
  url: nullableHttps,
  sort,
  published
});
export type Client = z.infer<typeof clientSchema>;

export const statSchema = z.object({
  value: text(12, 'Value'),
  label: text(60, 'Label'),
  sort,
  published
});
export type Stat = z.infer<typeof statSchema>;

export const teamMemberSchema = z.object({
  name: text(120, 'Name'),
  role: text(120, 'Role'),
  photo_media_id: nullableMedia,
  bio: nullableText(1000, 'Bio'),
  linkedin: nullableHttps,
  sort,
  published
});
export type TeamMember = z.infer<typeof teamMemberSchema>;

export const AUTHOR_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const authorSchema = z.object({
  slug: z
    .string()
    .trim()
    .max(80)
    .regex(AUTHOR_SLUG, 'Use lower-case words joined by -, e.g. jane-doe'),
  name: text(120, 'Name'),
  bio: nullableText(1000, 'Bio'),
  avatar_media_id: nullableMedia,
  same_as: z.array(httpsUrl).max(10, 'At most 10 profile links').default([]),
  published
});
export type Author = z.infer<typeof authorSchema>;

/** Publish-queue entity types of the collections, with their schema and admin form. */
export const collections = {
  testimonial: {
    label: 'Testimonials',
    singular: 'testimonial',
    table: 'testimonials',
    titleField: 'author',
    schema: testimonialSchema,
    fields: [
      { name: 'quote', label: 'Quote', type: 'textarea', required: true, max: 1000 },
      { name: 'author', label: 'Author', type: 'text', required: true, max: 120, half: true },
      { name: 'role', label: 'Role', type: 'text', max: 120, half: true },
      { name: 'company', label: 'Company', type: 'text', max: 120, half: true },
      {
        name: 'rating',
        label: 'Rating (1–5)',
        type: 'number',
        integer: true,
        min: 1,
        max: 5,
        half: true
      },
      { name: 'avatar_media_id', label: 'Photo', type: 'media' }
    ]
  },
  faq: {
    label: 'FAQs',
    singular: 'question',
    table: 'faqs',
    titleField: 'question',
    schema: faqSchema,
    fields: [
      { name: 'question', label: 'Question', type: 'text', required: true, max: 200 },
      { name: 'answer', label: 'Answer', type: 'textarea', required: true, max: 1500 }
    ]
  },
  client: {
    label: 'Clients',
    singular: 'client',
    table: 'clients',
    titleField: 'name',
    schema: clientSchema,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true, max: 120, half: true },
      {
        name: 'url',
        label: 'Website',
        type: 'text',
        max: 500,
        half: true,
        placeholder: 'https://'
      },
      { name: 'logo_media_id', label: 'Logo', type: 'media', required: true }
    ]
  },
  stat: {
    label: 'Stats',
    singular: 'stat',
    table: 'stats',
    titleField: 'label',
    schema: statSchema,
    fields: [
      {
        name: 'value',
        label: 'Value (as shown)',
        type: 'text',
        required: true,
        max: 12,
        half: true,
        placeholder: '150+'
      },
      { name: 'label', label: 'Label', type: 'text', required: true, max: 60, half: true }
    ]
  },
  team_member: {
    label: 'Team',
    singular: 'member',
    table: 'team_members',
    titleField: 'name',
    schema: teamMemberSchema,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true, max: 120, half: true },
      { name: 'role', label: 'Role', type: 'text', required: true, max: 120, half: true },
      { name: 'bio', label: 'Bio', type: 'textarea', max: 1000 },
      {
        name: 'linkedin',
        label: 'LinkedIn',
        type: 'text',
        max: 500,
        half: true,
        placeholder: 'https://www.linkedin.com/in/…'
      },
      { name: 'photo_media_id', label: 'Photo', type: 'media', half: true }
    ]
  },
  author: {
    label: 'Authors',
    singular: 'author',
    table: 'authors',
    titleField: 'name',
    schema: authorSchema,
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true, max: 120, half: true },
      {
        name: 'slug',
        label: 'Slug',
        type: 'text',
        required: true,
        max: 80,
        half: true,
        placeholder: 'jane-doe'
      },
      { name: 'bio', label: 'Bio', type: 'textarea', max: 1000 },
      { name: 'avatar_media_id', label: 'Photo', type: 'media', half: true },
      {
        name: 'same_as',
        label: 'Profile links',
        type: 'tags',
        maxItems: 10,
        half: true,
        description: 'Full https:// links (LinkedIn, GitHub, …), for search engines.'
      }
    ]
  }
} as const satisfies Record<
  string,
  {
    label: string;
    singular: string;
    table: string;
    titleField: string;
    schema: z.ZodType;
    fields: FieldDef[];
  }
>;

export type CollectionType = keyof typeof collections;
export const COLLECTION_TYPES = Object.keys(collections) as CollectionType[];
export const isCollectionType = (value: string): value is CollectionType =>
  Object.hasOwn(collections, value);

/** Fields every collection form ends with: order and visibility. */
export const collectionCommonFields: FieldDef[] = [
  {
    name: 'sort',
    label: 'Order',
    type: 'number',
    integer: true,
    required: true,
    default: 0,
    half: true,
    description: 'Lower numbers come first.'
  },
  {
    name: 'published',
    label: 'Visible on the site',
    type: 'toggle',
    half: true,
    default: true
  }
];
