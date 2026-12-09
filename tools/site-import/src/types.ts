import { z } from 'zod';

/** An image referenced by the live site, resolved to its original (un-optimised) URL. */
export const mediaRefSchema = z.object({
  src: z.url(),
  alt: z.string()
});
export type MediaRef = z.infer<typeof mediaRefSchema>;

export const linkSchema = z.object({
  label: z.string(),
  href: z.string()
});
export type Link = z.infer<typeof linkSchema>;

/** Content grouped under an h3/h4 inside a section: a card, step, persona, value, etc. */
export const itemSchema = z.object({
  title: z.string(),
  text: z.array(z.string()),
  image: mediaRefSchema.nullable(),
  href: z.string().nullable()
});
export type Item = z.infer<typeof itemSchema>;

export const sectionSchema = z.object({
  index: z.number().int().nonnegative(),
  id: z.string().nullable(),
  heading: z.string().nullable(),
  /** Paragraphs that come before the first item heading. */
  intro: z.array(z.string()),
  items: z.array(itemSchema),
  lists: z.array(z.array(z.string())),
  images: z.array(mediaRefSchema),
  ctas: z.array(linkSchema),
  /** Numbers that animate client-side (counters); captured from data attributes when present. */
  stats: z.array(z.object({ value: z.string(), label: z.string() }))
});
export type Section = z.infer<typeof sectionSchema>;

export const faqSchema = z.object({ question: z.string(), answer: z.string() });
export type Faq = z.infer<typeof faqSchema>;

/** One block of an article body, in reading order. */
export const articleNodeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['h2', 'h3', 'h4', 'p', 'quote']), text: z.string() }),
  z.object({ type: z.enum(['ul', 'ol']), items: z.array(z.string()) })
]);
export type ArticleNode = z.infer<typeof articleNodeSchema>;

export const pageExtractSchema = z.object({
  path: z.string(),
  url: z.url(),
  fetchedAt: z.iso.datetime(),
  meta: z.object({
    title: z.string().nullable(),
    description: z.string().nullable(),
    canonical: z.string().nullable(),
    robots: z.string().nullable(),
    ogTitle: z.string().nullable(),
    ogDescription: z.string().nullable(),
    ogImage: z.string().nullable()
  }),
  h1: z.string().nullable(),
  breadcrumbs: z.array(z.object({ name: z.string(), url: z.string() })),
  faqs: z.array(faqSchema),
  sections: z.array(sectionSchema),
  images: z.array(mediaRefSchema),
  links: z.object({ internal: z.array(z.string()), external: z.array(z.string()) }),
  /** The page's <article> body in reading order (empty when the page has no article). */
  article: z.array(articleNodeSchema).default([]),
  jsonLd: z.array(z.unknown())
});
export type PageExtract = z.infer<typeof pageExtractSchema>;

export const globalExtractSchema = z.object({
  logo: mediaRefSchema.nullable(),
  headerLinks: z.array(linkSchema),
  footer: z.object({
    headings: z.array(z.string()),
    links: z.array(linkSchema),
    text: z.array(z.string()),
    images: z.array(mediaRefSchema),
    emails: z.array(z.string()),
    phones: z.array(z.string()),
    socials: z.array(z.string())
  })
});
export type GlobalExtract = z.infer<typeof globalExtractSchema>;

export const mediaManifestEntrySchema = z.object({
  src: z.url(),
  file: z.string(),
  bytes: z.number().int().nonnegative(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  mime: z.string(),
  sha256: z.string(),
  alt: z.string(),
  usedOn: z.array(z.string())
});
export type MediaManifestEntry = z.infer<typeof mediaManifestEntrySchema>;
