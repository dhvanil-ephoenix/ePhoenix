import { z } from 'zod';
import type { FieldDef, RefCollection } from './fields';
import { navLinkFields } from './forms';
import { navLinkSchema } from './globals';
import { hrefSchema } from './href';
import { defineBlock, type BlockDefinition } from './registry';
import {
  headingSizeField,
  headingStyleShape,
  headingTagField,
  ITEM_TAG,
  itemTagShape
} from './headings';
import { CUSTOM_SECTION_FIELDS, customBlockSchema } from './custom';
import { BLOCK_LAYOUTS, designOf } from './design';
import { richTextSchema } from './richtext';

/*
 * Page blocks: the stored shape of each section type (Zod, the authority on
 * both sides) and the admin form that edits it (FieldDefs). Strings are
 * trimmed; optional strings are stored as null, never ''.
 */

// ── Shared pieces ─────────────────────────────────────────────────────────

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

const nullableHref = z
  .union([hrefSchema, z.literal('')])
  .nullish()
  .transform((v) => v || null);

const nullableLink = navLinkSchema.nullish().transform((v) => v ?? null);
const mediaId = z.uuid('Choose an image');
const nullableMediaId = z
  .uuid()
  .nullish()
  .transform((v) => v ?? null);

/** Ordered ids of collection rows; no duplicates. */
const idList = (label: string, min = 0, max = 50) =>
  z
    .array(z.uuid())
    .min(min, `${label} needs at least ${min}`)
    .max(max, `${label} holds at most ${max}`)
    .refine((ids) => new Set(ids).size === ids.length, `${label} lists an item twice`);

const HEADING = {
  name: 'heading',
  label: 'Heading',
  type: 'text',
  required: true,
  max: 120
} as const;
const OPTIONAL_HEADING = { name: 'heading', label: 'Heading', type: 'text', max: 120 } as const;
const INTRO = { name: 'intro', label: 'Intro', type: 'textarea', max: 400 } as const;
const EYEBROW = { name: 'eyebrow', label: 'Eyebrow', type: 'text', max: 60, half: true } as const;

// ── Heading tags and sizes ────────────────────────────────────────────────
//
// Every heading an editor writes can choose its HTML tag (h1–h6, or a plain paragraph) and its
// size on the theme's type scale, separately: the tag carries the page's structure (SEO, screen
// readers), the size only the look. Empty (null) keeps the section as designed, so stored pages
// need no change. Item titles (cards, rows, steps…) choose a tag only.

const HEADING_FIELDS: FieldDef[] = [
  HEADING,
  headingTagField('Heading tag'),
  headingSizeField('Heading size')
];
const OPTIONAL_HEADING_FIELDS: FieldDef[] = [
  OPTIONAL_HEADING,
  headingTagField('Heading tag'),
  headingSizeField('Heading size')
];

// ── Design options ────────────────────────────────────────────────────────
//
// Each block's Design group (design.ts): its panel tone, spacing, heading layout, layout and
// jump-nav label. All optional: null keeps the block as designed.

const PANEL = { tone: true, spacing: true } as const;
const D = {
  hero: designOf({ layouts: BLOCK_LAYOUTS.hero }),
  logo_wall: designOf({
    ...PANEL,
    head: true,
    layouts: BLOCK_LAYOUTS.logo_wall,
    autoLayout: 'Auto (a band on the home page)'
  }),
  stats: designOf({ ...PANEL, layouts: BLOCK_LAYOUTS.stats }),
  highlights: designOf({ ...PANEL, layouts: BLOCK_LAYOUTS.highlights }),
  cards: designOf({ ...PANEL, head: true, layouts: BLOCK_LAYOUTS.cards }),
  process: designOf({ ...PANEL, head: true, layouts: BLOCK_LAYOUTS.process }),
  text_media: designOf({ ...PANEL, layouts: BLOCK_LAYOUTS.text_media }),
  quote: designOf(PANEL),
  testimonials: designOf({ ...PANEL, layouts: BLOCK_LAYOUTS.testimonials }),
  faq: designOf(PANEL),
  team: designOf(PANEL),
  cta_banner: designOf({ ...PANEL, layouts: BLOCK_LAYOUTS.cta_banner }),
  rich_text: designOf(PANEL),
  lead_form: designOf(PANEL),
  collection_grid: designOf({ ...PANEL, head: true, layouts: BLOCK_LAYOUTS.collection_grid }),
  case_studies: designOf({ spacing: true, layouts: BLOCK_LAYOUTS.case_studies }),
  shared_section: designOf({}),
  tabs: designOf({ ...PANEL, head: true, layouts: BLOCK_LAYOUTS.tabs }),
  accordion: designOf({ ...PANEL, layouts: BLOCK_LAYOUTS.accordion }),
  comparison: designOf({ ...PANEL, head: true }),
  statement: designOf(PANEL),
  engagement: designOf({ ...PANEL, head: true }),
  tech_stack: designOf({ ...PANEL, head: true }),
  offices: designOf({ ...PANEL, head: true }),
  jump_nav: designOf({ layouts: BLOCK_LAYOUTS.jump_nav, anchor: false })
};

// ── hero ──────────────────────────────────────────────────────────────────

const focalSchema = z
  .object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) })
  .nullish()
  .transform((v) => v ?? null);

/** The most panels the photo-panels hero adds after its own. */
export const HERO_SLIDES_MAX = 4;
/** The fewest it needs: the hero's own panel and two more. */
export const HERO_SLIDES_MIN = 2;

/** One more panel of the photo-panels hero: its label, headline, text, photo and button. */
export const heroSlideSchema = z.object({
  label: text(40, 'Panel label'),
  headline: text(120, 'Panel headline'),
  text: nullableText(300, 'Panel text'),
  image: mediaId,
  focal: focalSchema,
  link: nullableLink
});
export type HeroSlide = z.infer<typeof heroSlideSchema>;

export const heroBlockSchema = z
  .object({
    ...headingStyleShape,
    ...D.hero.shape,
    eyebrow: nullableText(60, 'Eyebrow'),
    headline: text(120, 'Headline'),
    highlight: nullableText(120, 'Highlight'),
    subline: nullableText(300, 'Subline'),
    primaryCta: nullableLink,
    secondaryCta: nullableLink,
    image: mediaId,
    focal: focalSchema,
    /** The photo-panels layout: the panels after the hero's own (unused by the standard one). */
    slides: z
      .array(heroSlideSchema)
      .max(HERO_SLIDES_MAX, `At most ${HERO_SLIDES_MAX} more panels`)
      .default([]),
    messages: z.array(text(48, 'Message')).max(3, 'At most 3 messages').default([]),
    proof: z
      .array(z.object({ icon: z.enum(['star', 'check', 'none']), text: text(80, 'Proof text') }))
      .max(6, 'At most 6 proof points')
      .default([])
  })
  .refine((b) => !b.highlight || b.headline.includes(b.highlight), {
    path: ['highlight'],
    error: 'The highlight must be a part of the headline, written the same way'
  })
  .refine((b) => b.design?.layout !== 'panels' || b.slides.length >= HERO_SLIDES_MIN, {
    path: ['slides'],
    error: `Photo panels need at least ${HERO_SLIDES_MIN} more panels`
  });
export type HeroBlock = z.infer<typeof heroBlockSchema>;

const FOCAL_FIELD: FieldDef = {
  name: 'focal',
  label: 'Focal point',
  type: 'group',
  nullable: true,
  description: 'Where the image stays in view when it is cropped (0–100 from the left and top).',
  fields: [
    {
      name: 'x',
      label: 'Across (%)',
      type: 'number',
      required: true,
      min: 0,
      max: 100,
      half: true,
      default: 50
    },
    {
      name: 'y',
      label: 'Down (%)',
      type: 'number',
      required: true,
      min: 0,
      max: 100,
      half: true,
      default: 50
    }
  ]
};

const heroFields: FieldDef[] = [
  EYEBROW,
  { name: 'headline', label: 'Headline', type: 'text', required: true, max: 120 },
  headingTagField('Headline tag'),
  headingSizeField('Headline size'),
  {
    name: 'highlight',
    label: 'Highlighted words',
    type: 'text',
    max: 120,
    description: 'Optional: copy a phrase from the headline to show it in the accent colour.'
  },
  { name: 'subline', label: 'Subline', type: 'textarea', max: 300 },
  {
    name: 'primaryCta',
    label: 'Main button',
    type: 'group',
    nullable: true,
    fields: navLinkFields
  },
  {
    name: 'secondaryCta',
    label: 'Second button',
    type: 'group',
    nullable: true,
    fields: navLinkFields
  },
  { name: 'image', label: 'Image', type: 'media', required: true },
  FOCAL_FIELD,
  {
    name: 'slides',
    label: 'More panels',
    type: 'list',
    itemLabel: 'Panel',
    maxItems: HERO_SLIDES_MAX,
    description:
      'Shown with the Photo panels layout: the hero above is the first panel (its eyebrow labels it); add 2–4 more.',
    fields: [
      {
        name: 'label',
        label: 'Label',
        type: 'text',
        required: true,
        max: 40,
        half: true,
        description: 'Read sideways on the closed panel: 1–3 words.'
      },
      { name: 'headline', label: 'Headline', type: 'text', required: true, max: 120, half: true },
      { name: 'text', label: 'Text', type: 'textarea', max: 300 },
      { name: 'image', label: 'Image', type: 'media', required: true },
      FOCAL_FIELD,
      { name: 'link', label: 'Button', type: 'group', nullable: true, fields: navLinkFields }
    ]
  },
  {
    name: 'messages',
    label: 'Rotating messages',
    type: 'tags',
    max: 48,
    maxItems: 3,
    description: 'Up to 3 short lines (48 characters each).'
  },
  {
    name: 'proof',
    label: 'Proof points',
    type: 'list',
    itemLabel: 'Point',
    maxItems: 6,
    fields: [
      {
        name: 'icon',
        label: 'Icon',
        type: 'select',
        required: true,
        half: true,
        default: 'check',
        options: [
          { value: 'check', label: 'Check' },
          { value: 'star', label: 'Star' },
          { value: 'none', label: 'None' }
        ]
      },
      { name: 'text', label: 'Text', type: 'text', required: true, max: 80, half: true }
    ]
  },
  D.hero.field
];

// ── logo_wall, stats, testimonials, faq, team (collection references) ────

export const logoWallBlockSchema = z.object({
  ...headingStyleShape,
  ...D.logo_wall.shape,
  heading: nullableText(120, 'Heading'),
  clientIds: idList('Clients')
});
export type LogoWallBlock = z.infer<typeof logoWallBlockSchema>;

export const statsBlockSchema = z.object({
  ...headingStyleShape,
  ...D.stats.shape,
  heading: nullableText(120, 'Heading'),
  statIds: idList('Stats')
});
export type StatsBlock = z.infer<typeof statsBlockSchema>;

export const testimonialsBlockSchema = z.object({
  ...headingStyleShape,
  ...D.testimonials.shape,
  heading: nullableText(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  testimonialIds: idList('Testimonials')
});
export type TestimonialsBlock = z.infer<typeof testimonialsBlockSchema>;

export const faqBlockSchema = z.object({
  ...headingStyleShape,
  ...D.faq.shape,
  heading: nullableText(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  faqIds: idList('Questions', 1, 20)
});
export type FaqBlock = z.infer<typeof faqBlockSchema>;

export const teamBlockSchema = z.object({
  ...headingStyleShape,
  ...D.team.shape,
  ...itemTagShape,
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  memberIds: idList('Team members')
});
export type TeamBlock = z.infer<typeof teamBlockSchema>;

// ── highlights, cards, process ────────────────────────────────────────────

export const highlightsBlockSchema = z.object({
  ...headingStyleShape,
  ...D.highlights.shape,
  ...itemTagShape,
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  items: z
    .array(z.object({ title: text(80, 'Title'), text: text(240, 'Text'), href: nullableHref }))
    .max(12, 'At most 12 items')
});
export type HighlightsBlock = z.infer<typeof highlightsBlockSchema>;

export const CARD_VARIANTS = ['problem', 'capability', 'persona', 'value', 'feature'] as const;

export const cardsBlockSchema = z.object({
  ...headingStyleShape,
  ...D.cards.shape,
  ...itemTagShape,
  eyebrow: nullableText(60, 'Eyebrow'),
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  variant: z.enum(CARD_VARIANTS),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  items: z
    .array(
      z.object({
        title: text(80, 'Title'),
        text: text(400, 'Text'),
        href: nullableHref,
        image: nullableMediaId,
        /** The old way this card replaces; when every card has one the section shows as a ledger. */
        before: nullableText(60, 'Replaces')
      })
    )
    .min(1, 'Add at least one card')
    .max(12, 'At most 12 cards')
});
export type CardsBlock = z.infer<typeof cardsBlockSchema>;

export const processBlockSchema = z.object({
  ...headingStyleShape,
  ...D.process.shape,
  ...itemTagShape,
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  steps: z
    .array(z.object({ title: text(80, 'Title'), text: text(400, 'Text') }))
    .min(2, 'Add at least 2 steps')
    .max(8, 'At most 8 steps')
});
export type ProcessBlock = z.infer<typeof processBlockSchema>;

// ── text_media, quote, cta_banner, rich_text, lead_form ───────────────────

export const textMediaBlockSchema = z.object({
  ...headingStyleShape,
  ...D.text_media.shape,
  heading: text(120, 'Heading'),
  body: richTextSchema,
  image: nullableMediaId,
  imageSide: z.enum(['left', 'right'])
});
export type TextMediaBlock = z.infer<typeof textMediaBlockSchema>;

export const quoteBlockSchema = z.object({
  ...D.quote.shape,
  quote: text(400, 'Quote'),
  attribution: nullableText(120, 'Attribution')
});
export type QuoteBlock = z.infer<typeof quoteBlockSchema>;

export const ctaBannerBlockSchema = z.object({
  ...headingStyleShape,
  ...D.cta_banner.shape,
  heading: text(120, 'Heading'),
  text: nullableText(300, 'Text'),
  cta: navLinkSchema,
  secondary: nullableLink,
  /** Shown by the "With image" and "Beside" layouts. */
  image: nullableMediaId
});
export type CtaBannerBlock = z.infer<typeof ctaBannerBlockSchema>;

export const richTextBlockSchema = z.object({ ...D.rich_text.shape, body: richTextSchema });
export type RichTextBlock = z.infer<typeof richTextBlockSchema>;

/** The most client quotes a lead form shows beside it (two or more take turns). */
export const LEAD_FORM_QUOTES_MAX = 6;

/**
 * A lead form stored before it held several quotes ({ testimonialId }) as it is now
 * ({ testimonialIds }). Read wherever stored data is parsed or loaded into the editor.
 */
export function upgradeLeadForm(data: unknown): unknown {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  const { testimonialId, ...rest } = data as Record<string, unknown>;
  if (testimonialId === undefined) return data;
  if (Array.isArray(rest.testimonialIds)) return rest;
  return { ...rest, testimonialIds: typeof testimonialId === 'string' ? [testimonialId] : [] };
}

export const leadFormBlockSchema = z.preprocess(
  upgradeLeadForm,
  z.object({
    ...headingStyleShape,
    ...D.lead_form.shape,
    heading: text(120, 'Heading'),
    intro: nullableText(400, 'Intro'),
    submitLabel: text(40, 'Button label'),
    successMessage: text(300, 'Success message'),
    showContact: z.boolean(),
    /** Client quotes shown beside the form, in order; two or more take turns. */
    testimonialIds: idList('Client quotes', 0, LEAD_FORM_QUOTES_MAX).default([])
  })
);
export type LeadFormBlock = z.infer<typeof leadFormBlockSchema>;

export const COLLECTION_GRID_SOURCES = ['services', 'industries', 'case_studies', 'posts'] as const;

export const collectionGridBlockSchema = z.object({
  ...headingStyleShape,
  ...D.collection_grid.shape,
  ...itemTagShape,
  heading: nullableText(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  collection: z.enum(COLLECTION_GRID_SOURCES, 'Choose what to list'),
  groupByCategory: z.boolean(),
  limit: z.number().int().min(1).max(24).nullable()
});
export type CollectionGridBlock = z.infer<typeof collectionGridBlockSchema>;

export const caseStudiesBlockSchema = z.object({
  ...headingStyleShape,
  ...D.case_studies.shape,
  ...itemTagShape,
  heading: nullableText(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  caseStudyIds: idList('Case studies', 0, 12),
  limit: z.number().int().min(1).max(12)
});
export type CaseStudiesBlock = z.infer<typeof caseStudiesBlockSchema>;

// ── tabs, accordion, comparison, jump_nav ────────────────────────────────

export const tabsBlockSchema = z.object({
  ...headingStyleShape,
  ...itemTagShape,
  ...D.tabs.shape,
  eyebrow: nullableText(60, 'Eyebrow'),
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  items: z
    .array(
      z.object({
        label: text(40, 'Tab label'),
        title: nullableText(120, 'Title'),
        body: richTextSchema,
        image: nullableMediaId,
        /** The stacked cards layout: a small icon beside the title. */
        icon: nullableMediaId,
        /** The stacked cards layout: a button under the text. */
        link: nullableLink
      })
    )
    .min(2, 'Add at least 2 tabs')
    .max(10, 'At most 10 tabs')
});
export type TabsBlock = z.infer<typeof tabsBlockSchema>;

export const accordionBlockSchema = z.object({
  ...headingStyleShape,
  ...D.accordion.shape,
  eyebrow: nullableText(60, 'Eyebrow'),
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  image: nullableMediaId,
  firstOpen: z.boolean(),
  items: z
    .array(z.object({ title: text(120, 'Title'), body: richTextSchema }))
    .min(1, 'Add at least one item')
    .max(20, 'At most 20 items')
});
export type AccordionBlock = z.infer<typeof accordionBlockSchema>;

export const COMPARISON_COLUMNS = ['a', 'b', 'c'] as const;

export const comparisonBlockSchema = z.object({
  ...headingStyleShape,
  ...D.comparison.shape,
  eyebrow: nullableText(60, 'Eyebrow'),
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  columnA: text(60, 'First column'),
  columnB: text(60, 'Second column'),
  columnC: nullableText(60, 'Third column'),
  /** The column to stand out (ours). */
  highlight: z
    .enum(COMPARISON_COLUMNS)
    .nullish()
    .transform((v) => v ?? null),
  rows: z
    .array(
      z.object({
        label: text(80, 'Row label'),
        a: nullableText(300, 'First column'),
        b: nullableText(300, 'Second column'),
        c: nullableText(300, 'Third column')
      })
    )
    .min(1, 'Add at least one row')
    .max(12, 'At most 12 rows')
});
export type ComparisonBlock = z.infer<typeof comparisonBlockSchema>;

// ── statement, engagement ─────────────────────────────────────────────────

/** One sentence shown very large, a phrase or figure in it picked out in the accent colour. */
export const statementBlockSchema = z
  .object({
    ...D.statement.shape,
    eyebrow: nullableText(60, 'Eyebrow'),
    statement: text(240, 'Statement'),
    highlight: nullableText(80, 'Highlighted words'),
    source: nullableText(120, 'Source'),
    link: nullableLink
  })
  .refine((b) => !b.highlight || b.statement.includes(b.highlight), {
    path: ['highlight'],
    error: 'The highlighted words must be a part of the statement, written the same way'
  });
export type StatementBlock = z.infer<typeof statementBlockSchema>;

export const ENGAGEMENT_MODELS_MIN = 2;
export const ENGAGEMENT_MODELS_MAX = 4;

/** One way of working with us: its name, who it suits, what it includes; one may be recommended. */
export const engagementModelSchema = z.object({
  name: text(60, 'Name'),
  tagline: nullableText(120, 'Tagline'),
  bestFor: nullableText(160, 'Best for'),
  points: z.array(text(90, 'Point')).max(6, 'At most 6 points').default([]),
  link: nullableLink,
  recommended: z.boolean().default(false)
});
export type EngagementModel = z.infer<typeof engagementModelSchema>;

export const engagementBlockSchema = z.object({
  ...headingStyleShape,
  ...itemTagShape,
  ...D.engagement.shape,
  eyebrow: nullableText(60, 'Eyebrow'),
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  models: z
    .array(engagementModelSchema)
    .min(ENGAGEMENT_MODELS_MIN, `Add at least ${ENGAGEMENT_MODELS_MIN} ways of working`)
    .max(ENGAGEMENT_MODELS_MAX, `At most ${ENGAGEMENT_MODELS_MAX} ways of working`)
    .refine(
      (models) => models.filter((m) => m.recommended).length <= 1,
      'Only one way of working can be recommended'
    )
});
export type EngagementBlock = z.infer<typeof engagementBlockSchema>;

// ── tech_stack ────────────────────────────────────────────────────────────

export const TECH_GROUPS_MIN = 2;
export const TECH_GROUPS_MAX = 8;
export const TECH_TOOLS_MAX = 16;

/** One group of the tech stack: its name, an optional icon and summary, and its tools. */
export const techGroupSchema = z.object({
  name: text(40, 'Group name'),
  icon: nullableMediaId,
  summary: nullableText(200, 'Summary'),
  tools: z
    .array(text(40, 'Tool'))
    .min(1, 'Add at least one tool')
    .max(TECH_TOOLS_MAX, `At most ${TECH_TOOLS_MAX} tools`)
});
export type TechGroup = z.infer<typeof techGroupSchema>;

export const techStackBlockSchema = z.object({
  ...headingStyleShape,
  ...D.tech_stack.shape,
  eyebrow: nullableText(60, 'Eyebrow'),
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  groups: z
    .array(techGroupSchema)
    .min(TECH_GROUPS_MIN, `Add at least ${TECH_GROUPS_MIN} groups`)
    .max(TECH_GROUPS_MAX, `At most ${TECH_GROUPS_MAX} groups`)
});
export type TechStackBlock = z.infer<typeof techStackBlockSchema>;

// ── offices ───────────────────────────────────────────────────────────────

export const OFFICE_KINDS = ['hq', 'delivery', 'office', 'partner'] as const;
export type OfficeKind = (typeof OFFICE_KINDS)[number];
export const OFFICE_KIND_LABELS: Record<OfficeKind, string> = {
  hq: 'Headquarters',
  delivery: 'Delivery centre',
  office: 'Office',
  partner: 'Partner'
};
export const OFFICES_MAX = 24;
const OFFICE_PHONE = /^\+?[0-9 ()-]{6,20}$/;

/** One office: where it is (city, country, address and a point on the map) and how to reach it. */
export const officeSchema = z
  .object({
    city: text(60, 'City'),
    country: text(60, 'Country'),
    kind: z.enum(OFFICE_KINDS).default('office'),
    address: nullableText(300, 'Address'),
    phone: nullableText(30, 'Phone').refine(
      (v) => v === null || OFFICE_PHONE.test(v),
      'Enter a phone number (digits, spaces, + and - only)'
    ),
    email: z
      .union([z.email('Enter a valid email address'), z.literal('')])
      .nullish()
      .transform((v) => v || null),
    lat: z
      .number()
      .min(-90, 'Latitude runs from -90 to 90')
      .max(90, 'Latitude runs from -90 to 90')
      .nullish()
      .transform((v) => v ?? null),
    lng: z
      .number()
      .min(-180, 'Longitude runs from -180 to 180')
      .max(180, 'Longitude runs from -180 to 180')
      .nullish()
      .transform((v) => v ?? null)
  })
  .refine((o) => (o.lat === null) === (o.lng === null), {
    path: ['lng'],
    error: 'Give both latitude and longitude, or neither'
  });
export type Office = z.infer<typeof officeSchema>;

export const officesBlockSchema = z.object({
  ...headingStyleShape,
  ...itemTagShape,
  ...D.offices.shape,
  eyebrow: nullableText(60, 'Eyebrow'),
  heading: text(120, 'Heading'),
  intro: nullableText(400, 'Intro'),
  offices: z
    .array(officeSchema)
    .min(1, 'Add at least one office')
    .max(OFFICES_MAX, `At most ${OFFICES_MAX} offices`)
});
export type OfficesBlock = z.infer<typeof officesBlockSchema>;

export const jumpNavBlockSchema = z.object({
  ...D.jump_nav.shape,
  label: nullableText(40, 'Label'),
  cta: nullableLink
});
export type JumpNavBlock = z.infer<typeof jumpNavBlockSchema>;

// ── shared_section ────────────────────────────────────────────────────────

/**
 * A section that shows a section template (catalog: section_template) as it is now: edit the
 * template once and every page that uses it changes.
 */
export const sharedSectionBlockSchema = z.object({
  ...D.shared_section.shape,
  templateId: z.uuid('Choose a template')
});
export type SharedSectionBlock = z.infer<typeof sharedSectionBlockSchema>;

// ── Registry ──────────────────────────────────────────────────────────────

const refsField = (
  name: string,
  label: string,
  collection: RefCollection,
  opts: { minItems?: number; maxItems?: number; emptyHint?: string } = {}
): FieldDef => ({ name, label, type: 'refs', collection, ...opts });

const linkItemFields = (textMax: number, withImage: boolean): FieldDef[] => [
  { name: 'title', label: 'Title', type: 'text', required: true, max: 80 },
  { name: 'text', label: 'Text', type: 'textarea', required: true, max: textMax },
  { name: 'href', label: 'Link', type: 'href', half: true },
  ...(withImage ? [{ name: 'image', label: 'Image', type: 'media', half: true } as FieldDef] : [])
];

/** Every block a page can contain, keyed by its stored `type`. */
export const blocks = {
  hero: defineBlock({ type: 'hero', label: 'Hero', schema: heroBlockSchema, fields: heroFields }),
  logo_wall: defineBlock({
    type: 'logo_wall',
    label: 'Client logos',
    schema: logoWallBlockSchema,
    fields: [
      ...OPTIONAL_HEADING_FIELDS,
      refsField('clientIds', 'Clients', 'clients', {
        emptyHint: 'Empty shows every published client.'
      }),
      D.logo_wall.field
    ]
  }),
  stats: defineBlock({
    type: 'stats',
    label: 'Stats',
    schema: statsBlockSchema,
    fields: [OPTIONAL_HEADING, refsField('statIds', 'Stats', 'stats'), D.stats.field]
  }),
  highlights: defineBlock({
    type: 'highlights',
    label: 'Highlights (ruled rows)',
    schema: highlightsBlockSchema,
    fields: [
      ...HEADING_FIELDS,
      ITEM_TAG,
      INTRO,
      {
        name: 'items',
        label: 'Rows',
        type: 'list',
        itemLabel: 'Row',
        maxItems: 12,
        fields: linkItemFields(240, false)
      },
      D.highlights.field
    ]
  }),
  cards: defineBlock({
    type: 'cards',
    label: 'Cards',
    schema: cardsBlockSchema,
    fields: [
      EYEBROW,
      ...HEADING_FIELDS,
      ITEM_TAG,
      INTRO,
      {
        name: 'variant',
        label: 'Card style',
        type: 'select',
        required: true,
        half: true,
        default: 'capability',
        options: [
          { value: 'problem', label: 'Problem / pain point' },
          { value: 'capability', label: 'Capability' },
          { value: 'persona', label: 'Who it is for' },
          { value: 'value', label: 'Value' },
          { value: 'feature', label: 'Feature' }
        ]
      },
      {
        name: 'columns',
        label: 'Columns',
        type: 'select',
        numeric: true,
        required: true,
        half: true,
        default: '3',
        options: [
          { value: '2', label: '2' },
          { value: '3', label: '3' },
          { value: '4', label: '4' }
        ]
      },
      {
        name: 'items',
        label: 'Cards',
        type: 'list',
        itemLabel: 'Card',
        minItems: 1,
        maxItems: 12,
        description:
          'Fill “Replaces” on every card to show the section as a ledger: the old way struck out → the card title, with its text as the note.',
        fields: [
          ...linkItemFields(400, true),
          { name: 'before', label: 'Replaces (old way)', type: 'text', max: 60 }
        ]
      },
      D.cards.field
    ]
  }),
  process: defineBlock({
    type: 'process',
    label: 'Process steps',
    schema: processBlockSchema,
    fields: [
      ...HEADING_FIELDS,
      ITEM_TAG,
      INTRO,
      {
        name: 'steps',
        label: 'Steps',
        type: 'list',
        itemLabel: 'Step',
        minItems: 2,
        maxItems: 8,
        fields: [
          { name: 'title', label: 'Title', type: 'text', required: true, max: 80 },
          { name: 'text', label: 'Text', type: 'textarea', required: true, max: 400 }
        ]
      },
      D.process.field
    ]
  }),
  text_media: defineBlock({
    type: 'text_media',
    label: 'Text and image',
    schema: textMediaBlockSchema,
    fields: [
      ...HEADING_FIELDS,
      { name: 'body', label: 'Text', type: 'richtext', required: true },
      { name: 'image', label: 'Image', type: 'media', half: true },
      {
        name: 'imageSide',
        label: 'Image side',
        type: 'select',
        required: true,
        half: true,
        default: 'right',
        options: [
          { value: 'left', label: 'Left' },
          { value: 'right', label: 'Right' }
        ]
      },
      D.text_media.field
    ]
  }),
  quote: defineBlock({
    type: 'quote',
    label: 'Pull quote',
    schema: quoteBlockSchema,
    fields: [
      { name: 'quote', label: 'Quote', type: 'textarea', required: true, max: 400 },
      { name: 'attribution', label: 'Attribution', type: 'text', max: 120 },
      D.quote.field
    ]
  }),
  testimonials: defineBlock({
    type: 'testimonials',
    label: 'Testimonials',
    schema: testimonialsBlockSchema,
    fields: [
      ...OPTIONAL_HEADING_FIELDS,
      INTRO,
      refsField('testimonialIds', 'Testimonials', 'testimonials', {
        emptyHint: 'Empty shows every published testimonial.'
      }),
      D.testimonials.field
    ]
  }),
  faq: defineBlock({
    type: 'faq',
    label: 'FAQ',
    schema: faqBlockSchema,
    fields: [
      ...OPTIONAL_HEADING_FIELDS,
      INTRO,
      refsField('faqIds', 'Questions', 'faqs', { minItems: 1, maxItems: 20 }),
      D.faq.field
    ]
  }),
  team: defineBlock({
    type: 'team',
    label: 'Team',
    schema: teamBlockSchema,
    fields: [
      ...HEADING_FIELDS,
      ITEM_TAG,
      INTRO,
      refsField('memberIds', 'Team members', 'team', {
        emptyHint: 'Empty shows every published member.'
      }),
      D.team.field
    ]
  }),
  cta_banner: defineBlock({
    type: 'cta_banner',
    label: 'Call-to-action banner',
    schema: ctaBannerBlockSchema,
    fields: [
      ...HEADING_FIELDS,
      { name: 'text', label: 'Text', type: 'textarea', max: 300 },
      { name: 'cta', label: 'Button', type: 'group', fields: navLinkFields },
      {
        name: 'secondary',
        label: 'Second link',
        type: 'group',
        nullable: true,
        fields: navLinkFields
      },
      {
        name: 'image',
        label: 'Image',
        type: 'media',
        description: 'Shown by the “With image” and “Beside the section above” layouts.'
      },
      D.cta_banner.field
    ]
  }),
  rich_text: defineBlock({
    type: 'rich_text',
    label: 'Rich text',
    schema: richTextBlockSchema,
    fields: [{ name: 'body', label: 'Text', type: 'richtext', required: true }, D.rich_text.field]
  }),
  lead_form: defineBlock({
    type: 'lead_form',
    label: 'Lead form',
    schema: leadFormBlockSchema,
    fields: [
      ...HEADING_FIELDS,
      INTRO,
      {
        name: 'submitLabel',
        label: 'Button label',
        type: 'text',
        required: true,
        max: 40,
        half: true
      },
      {
        name: 'showContact',
        label: 'Show contact details next to the form',
        type: 'toggle',
        half: true,
        default: true
      },
      {
        name: 'successMessage',
        label: 'Message after sending',
        type: 'textarea',
        required: true,
        max: 300
      },
      refsField('testimonialIds', 'Client quotes beside the form', 'testimonials', {
        maxItems: LEAD_FORM_QUOTES_MAX,
        emptyHint: 'Empty shows none. Two or more take turns.'
      }),
      D.lead_form.field
    ]
  }),
  collection_grid: defineBlock({
    type: 'collection_grid',
    label: 'Collection list',
    schema: collectionGridBlockSchema,
    fields: [
      ...OPTIONAL_HEADING_FIELDS,
      ITEM_TAG,
      INTRO,
      {
        name: 'collection',
        label: 'List',
        type: 'select',
        required: true,
        options: [
          { value: 'services', label: 'Services' },
          { value: 'industries', label: 'Industries' },
          { value: 'case_studies', label: 'Case studies' },
          { value: 'posts', label: 'Blog posts' }
        ]
      },
      { name: 'groupByCategory', label: 'Group services by category', type: 'toggle' },
      {
        name: 'limit',
        label: 'How many (empty = all; posts are paginated)',
        type: 'number',
        min: 1,
        max: 24,
        integer: true
      },
      D.collection_grid.field
    ]
  }),
  case_studies: defineBlock({
    type: 'case_studies',
    label: 'Case studies',
    schema: caseStudiesBlockSchema,
    fields: [
      ...OPTIONAL_HEADING_FIELDS,
      ITEM_TAG,
      INTRO,
      refsField('caseStudyIds', 'Case studies', 'case_studies', {
        maxItems: 12,
        emptyHint: 'Empty shows the latest case studies.'
      }),
      {
        name: 'limit',
        label: 'How many',
        type: 'number',
        required: true,
        min: 1,
        max: 12,
        integer: true
      },
      D.case_studies.field
    ]
  }),
  custom: defineBlock({
    type: 'custom',
    label: 'Custom section',
    schema: customBlockSchema,
    fields: CUSTOM_SECTION_FIELDS
  }),
  tabs: defineBlock({
    type: 'tabs',
    label: 'Tabs',
    schema: tabsBlockSchema,
    fields: [
      EYEBROW,
      ...HEADING_FIELDS,
      ITEM_TAG,
      INTRO,
      {
        name: 'items',
        label: 'Tabs',
        type: 'list',
        itemLabel: 'Tab',
        minItems: 2,
        maxItems: 10,
        fields: [
          { name: 'label', label: 'Tab label', type: 'text', required: true, max: 40, half: true },
          { name: 'title', label: 'Title', type: 'text', max: 120, half: true },
          { name: 'body', label: 'Text', type: 'richtext', required: true },
          { name: 'image', label: 'Image', type: 'media', half: true },
          {
            name: 'icon',
            label: 'Icon',
            type: 'media',
            half: true,
            description: 'Shown with the Stacked cards layout, beside the title.'
          },
          {
            name: 'link',
            label: 'Button',
            type: 'group',
            nullable: true,
            fields: navLinkFields,
            description: 'Shown with the Stacked cards layout, under the text.'
          }
        ]
      },
      D.tabs.field
    ]
  }),
  accordion: defineBlock({
    type: 'accordion',
    label: 'Accordion',
    schema: accordionBlockSchema,
    fields: [
      EYEBROW,
      ...HEADING_FIELDS,
      INTRO,
      { name: 'image', label: 'Image', type: 'media', half: true },
      { name: 'firstOpen', label: 'Open the first item', type: 'toggle', half: true },
      {
        name: 'items',
        label: 'Items',
        type: 'list',
        itemLabel: 'Item',
        minItems: 1,
        maxItems: 20,
        fields: [
          { name: 'title', label: 'Title', type: 'text', required: true, max: 120 },
          { name: 'body', label: 'Text', type: 'richtext', required: true }
        ]
      },
      D.accordion.field
    ]
  }),
  comparison: defineBlock({
    type: 'comparison',
    label: 'Comparison table',
    schema: comparisonBlockSchema,
    fields: [
      EYEBROW,
      ...HEADING_FIELDS,
      INTRO,
      { name: 'columnA', label: 'First column', type: 'text', required: true, max: 60, half: true },
      {
        name: 'columnB',
        label: 'Second column',
        type: 'text',
        required: true,
        max: 60,
        half: true
      },
      { name: 'columnC', label: 'Third column (optional)', type: 'text', max: 60, half: true },
      {
        name: 'highlight',
        label: 'Stand-out column',
        type: 'select',
        half: true,
        emptyLabel: 'None',
        options: [
          { value: 'a', label: 'First' },
          { value: 'b', label: 'Second' },
          { value: 'c', label: 'Third' }
        ]
      },
      {
        name: 'rows',
        label: 'Rows',
        type: 'list',
        itemLabel: 'Row',
        minItems: 1,
        maxItems: 12,
        fields: [
          { name: 'label', label: 'Row label', type: 'text', required: true, max: 80 },
          { name: 'a', label: 'First column', type: 'textarea', max: 300 },
          { name: 'b', label: 'Second column', type: 'textarea', max: 300 },
          { name: 'c', label: 'Third column', type: 'textarea', max: 300 }
        ]
      },
      D.comparison.field
    ]
  }),
  statement: defineBlock({
    type: 'statement',
    label: 'Big statement',
    schema: statementBlockSchema,
    fields: [
      EYEBROW,
      {
        name: 'statement',
        label: 'Statement',
        type: 'textarea',
        required: true,
        max: 240,
        description: 'One sentence, shown very large. Under about 160 characters reads best.'
      },
      {
        name: 'highlight',
        label: 'Highlighted words',
        type: 'text',
        max: 80,
        description:
          'Optional: copy a phrase or figure from the statement to show it in the accent colour.'
      },
      {
        name: 'source',
        label: 'Source',
        type: 'text',
        max: 120,
        description: 'Optional: who said it, or where the figure comes from.'
      },
      { name: 'link', label: 'Link', type: 'group', nullable: true, fields: navLinkFields },
      D.statement.field
    ]
  }),
  engagement: defineBlock({
    type: 'engagement',
    label: 'Ways to work with us',
    schema: engagementBlockSchema,
    fields: [
      EYEBROW,
      ...HEADING_FIELDS,
      ITEM_TAG,
      INTRO,
      {
        name: 'models',
        label: 'Ways of working',
        type: 'list',
        itemLabel: 'Way of working',
        minItems: ENGAGEMENT_MODELS_MIN,
        maxItems: ENGAGEMENT_MODELS_MAX,
        fields: [
          {
            name: 'name',
            label: 'Name',
            type: 'text',
            required: true,
            max: 60,
            half: true,
            placeholder: 'Dedicated team'
          },
          {
            name: 'recommended',
            label: 'Recommended',
            type: 'toggle',
            half: true,
            description: 'Raises this card and tags it. One at most.'
          },
          { name: 'tagline', label: 'Tagline', type: 'text', max: 120 },
          { name: 'bestFor', label: 'Best for', type: 'textarea', max: 160 },
          {
            name: 'points',
            label: 'What it includes',
            type: 'tags',
            max: 90,
            maxItems: 6,
            description: 'Up to 6 short lines, shown as a checked list.'
          },
          { name: 'link', label: 'Button', type: 'group', nullable: true, fields: navLinkFields }
        ]
      },
      D.engagement.field
    ]
  }),
  tech_stack: defineBlock({
    type: 'tech_stack',
    label: 'Tech stack',
    schema: techStackBlockSchema,
    fields: [
      EYEBROW,
      ...HEADING_FIELDS,
      INTRO,
      {
        name: 'groups',
        label: 'Groups',
        type: 'list',
        itemLabel: 'Group',
        minItems: TECH_GROUPS_MIN,
        maxItems: TECH_GROUPS_MAX,
        description: 'Each group is a tab: its name on the tab, its tools as chips.',
        fields: [
          {
            name: 'name',
            label: 'Name',
            type: 'text',
            required: true,
            max: 40,
            half: true,
            placeholder: 'Cloud'
          },
          {
            name: 'icon',
            label: 'Icon',
            type: 'media',
            half: true,
            description: 'Optional: a small square icon shown on the tab.'
          },
          { name: 'summary', label: 'Summary', type: 'textarea', max: 200 },
          {
            name: 'tools',
            label: 'Tools',
            type: 'tags',
            required: true,
            max: 40,
            maxItems: TECH_TOOLS_MAX,
            description: `1–${TECH_TOOLS_MAX} tools, platforms or languages, shown as chips.`
          }
        ]
      },
      D.tech_stack.field
    ]
  }),
  offices: defineBlock({
    type: 'offices',
    label: 'Offices map',
    schema: officesBlockSchema,
    fields: [
      EYEBROW,
      ...HEADING_FIELDS,
      ITEM_TAG,
      INTRO,
      {
        name: 'offices',
        label: 'Offices',
        type: 'list',
        itemLabel: 'Office',
        minItems: 1,
        maxItems: OFFICES_MAX,
        description: 'Each office is a card under the map, and a pin on it when it has a position.',
        fields: [
          { name: 'city', label: 'City', type: 'text', required: true, max: 60, half: true },
          { name: 'country', label: 'Country', type: 'text', required: true, max: 60, half: true },
          {
            name: 'kind',
            label: 'Kind',
            type: 'select',
            required: true,
            half: true,
            default: 'office',
            options: OFFICE_KINDS.map((kind) => ({ value: kind, label: OFFICE_KIND_LABELS[kind] }))
          },
          { name: 'address', label: 'Address', type: 'textarea', max: 300 },
          { name: 'phone', label: 'Phone', type: 'text', format: 'phone', max: 30, half: true },
          { name: 'email', label: 'Email', type: 'text', format: 'email', max: 254, half: true },
          {
            name: 'lat',
            label: 'Latitude',
            type: 'number',
            min: -90,
            max: 90,
            half: true,
            description: 'For the pin: from any online map (e.g. 51.5072 for London).'
          },
          {
            name: 'lng',
            label: 'Longitude',
            type: 'number',
            min: -180,
            max: 180,
            half: true,
            description: 'West is negative (e.g. -0.1276 for London).'
          }
        ]
      },
      D.offices.field
    ]
  }),
  jump_nav: defineBlock({
    type: 'jump_nav',
    label: 'Jump-nav',
    schema: jumpNavBlockSchema,
    fields: [
      {
        name: 'label',
        label: 'Label',
        type: 'text',
        max: 40,
        placeholder: 'On this page',
        description: 'Lists the sections below it that have a jump-nav label (in their Design tab).'
      },
      { name: 'cta', label: 'Button', type: 'group', nullable: true, fields: navLinkFields },
      D.jump_nav.field
    ]
  }),
  shared_section: defineBlock({
    type: 'shared_section',
    label: 'Shared section (a template, kept in sync)',
    schema: sharedSectionBlockSchema,
    fields: [
      {
        name: 'templateId',
        label: 'Template',
        type: 'ref',
        collection: 'section_templates',
        required: true,
        description:
          'Shows the template as it is now: editing the template changes every page that uses it.'
      },
      D.shared_section.field
    ]
  })
} as const satisfies Record<string, BlockDefinition>;

export type BlockType = keyof typeof blocks;
export const BLOCK_TYPES = Object.keys(blocks) as BlockType[];

export const isBlockType = (value: string): value is BlockType => Object.hasOwn(blocks, value);

/** Stored data of one block type. */
export type BlockData<T extends BlockType> = z.infer<(typeof blocks)[T]['schema']>;

// ── Sections ──────────────────────────────────────────────────────────────

const sectionOf = <T extends BlockType>(type: T) =>
  z.object({
    id: z.uuid(),
    type: z.literal(type),
    hidden: z.boolean().default(false),
    data: blocks[type].schema as (typeof blocks)[T]['schema']
  });

/** One section of a page: a typed block, its id and whether it is hidden. */
export const sectionSchema = z.discriminatedUnion('type', [
  sectionOf('hero'),
  sectionOf('logo_wall'),
  sectionOf('stats'),
  sectionOf('highlights'),
  sectionOf('cards'),
  sectionOf('process'),
  sectionOf('text_media'),
  sectionOf('quote'),
  sectionOf('testimonials'),
  sectionOf('faq'),
  sectionOf('team'),
  sectionOf('cta_banner'),
  sectionOf('rich_text'),
  sectionOf('lead_form'),
  sectionOf('collection_grid'),
  sectionOf('case_studies'),
  sectionOf('custom'),
  sectionOf('shared_section'),
  sectionOf('tabs'),
  sectionOf('accordion'),
  sectionOf('comparison'),
  sectionOf('statement'),
  sectionOf('engagement'),
  sectionOf('tech_stack'),
  sectionOf('offices'),
  sectionOf('jump_nav')
]);
export type Section = z.infer<typeof sectionSchema>;

/** A page's sections: at most 40, ids unique, at most one jump-nav. */
export const sectionsSchema = z
  .array(sectionSchema)
  .max(40, 'A page holds at most 40 sections')
  .refine((list) => new Set(list.map((s) => s.id)).size === list.length, 'Two sections share an id')
  .refine(
    (list) => list.filter((s) => s.type === 'jump_nav').length <= 1,
    'A page holds at most one jump-nav'
  );

/** Every registered block, keyed by type (frozen). */
export const blockRegistry: Readonly<Record<BlockType, BlockDefinition>> = Object.freeze(blocks);
