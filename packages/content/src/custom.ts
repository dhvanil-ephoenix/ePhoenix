import { z } from 'zod';
import type { FieldDef } from './fields';
import {
  HEADING_SIZES,
  HEADING_TAGS,
  ITEM_TAGS,
  SIZE_LABELS,
  TAG_LABELS,
  type HeadingSize,
  type HeadingTag
} from './headings';
import { designOf } from './design';
import { hrefSchema } from './href';
import { richTextSchema } from './richtext';

/*
 * The custom section: a section an editor builds from small elements instead of picking a
 * finished one. Its shape is fixed and shallow,
 *
 *   section › rows (1–4 columns in a set layout) › columns › elements
 *
 * with cards the only element that holds a list. Every choice is from a list that maps to the
 * site's theme (colours, sizes, spacing, cut corners, motion), so a custom section always looks
 * like the rest of the site. The same rules are checked in the database
 * (supabase/migrations/*_custom_sections.sql).
 */

// ── Limits and lists ──────────────────────────────────────────────────────

export const CUSTOM_LIMITS = {
  rows: 12,
  elementsPerColumn: 20,
  elements: 120,
  cards: 12,
  listItems: 20
} as const;

/** Each row layout and its column count; the numbers are the columns' relative widths. */
export const ROW_LAYOUTS = {
  '1': 1,
  '1-1': 2,
  '2-1': 2,
  '1-2': 2,
  '1-1-1': 3,
  '1-2-1': 3,
  '1-1-1-1': 4
} as const;
export type RowLayout = keyof typeof ROW_LAYOUTS;
export const ROW_LAYOUT_KEYS = Object.keys(ROW_LAYOUTS) as [RowLayout, ...RowLayout[]];
/** Each layout in words, for the builder. */
export const ROW_LAYOUT_LABELS: Record<RowLayout, string> = {
  '1': 'One column',
  '1-1': 'Two halves',
  '2-1': 'Wide, then narrow',
  '1-2': 'Narrow, then wide',
  '1-1-1': 'Three thirds',
  '1-2-1': 'Narrow, wide, narrow',
  '1-1-1-1': 'Four quarters'
};

export const BACKGROUNDS = ['ground', 'sheet', 'sheet_alt', 'navy', 'photo'] as const;
export const SPACINGS = ['tight', 'normal', 'loose'] as const;
export const WIDTHS = ['narrow', 'normal', 'wide', 'full'] as const;
export const ALIGNS = ['start', 'center', 'end'] as const;
export const VALIGNS = ['start', 'center', 'end'] as const;
export const MOTIONS = ['none', 'fade', 'rise', 'slide', 'reveal'] as const;
export const HIDE_ON = ['phone', 'desktop'] as const;
export const TEXT_COLOURS = ['ink', 'blue', 'deep', 'muted'] as const;
export const CUTS = ['a', 'b', 'c', 'd', 'none'] as const;
export const RATIOS = ['auto', '1:1', '4:3', '16:9', '3:4'] as const;
export const BUTTON_VARIANTS = ['solid', 'outline', 'live'] as const;
export const LIST_STYLES = ['bullet', 'check', 'number'] as const;
export const ARROW_DIRECTIONS = ['down', 'right'] as const;
export const LENGTHS = ['short', 'medium', 'long'] as const;
export const SPACER_SIZES = ['s', 'm', 'l', 'xl'] as const;
export const EMBED_HEIGHTS = ['short', 'medium', 'tall'] as const;

export const ELEMENT_TYPES = [
  'heading',
  'eyebrow',
  'text',
  'image',
  'button',
  'list',
  'stat',
  'quote',
  'video',
  'embed',
  'arrow',
  'divider',
  'spacer',
  'cards'
] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

// ── Embeds: an allow-list, never raw HTML ─────────────────────────────────

/**
 * The iframe source for a pasted video or embed URL, or null when its host is not allowed. Only
 * https, and only these providers; YouTube plays from its no-cookie domain.
 */
export function embedSource(url: string, kind: 'video' | 'embed'): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // YouTube: watch?v=, youtu.be/, /embed/, /shorts/.
  const youtubeId =
    host === 'youtu.be'
      ? path.slice(1)
      : ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(
            host
          )
        ? path === '/watch'
          ? parsed.searchParams.get('v')
          : (/^\/(?:embed|shorts)\/([^/]+)/.exec(path)?.[1] ?? null)
        : null;
  if (youtubeId !== null)
    return /^[\w-]{6,20}$/.test(youtubeId)
      ? `https://www.youtube-nocookie.com/embed/${youtubeId}`
      : null;

  // Vimeo: vimeo.com/123 or player.vimeo.com/video/123.
  const vimeoId =
    host === 'vimeo.com' || host === 'www.vimeo.com'
      ? /^\/(\d+)/.exec(path)?.[1]
      : host === 'player.vimeo.com'
        ? /^\/video\/(\d+)/.exec(path)?.[1]
        : undefined;
  if (vimeoId) return `https://player.vimeo.com/video/${vimeoId}`;
  if (kind === 'video') return null;

  // Embeds: maps, scheduling and forms.
  if ((host === 'www.google.com' || host === 'maps.google.com') && path.startsWith('/maps/embed'))
    return parsed.toString();
  if (host === 'calendly.com' && path.length > 1) return parsed.toString();
  if ((host === 'form.typeform.com' || host.endsWith('.typeform.com')) && path.startsWith('/to/'))
    return parsed.toString();
  return null;
}

// ── Element schemas ───────────────────────────────────────────────────────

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
const nullableEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .enum(values)
    .nullish()
    .transform((v) => v ?? null);
const nullableHref = z
  .union([hrefSchema, z.literal('')])
  .nullish()
  .transform((v) => v || null);
const mediaId = z.uuid('Choose an image');
const nullableMediaId = z
  .uuid()
  .nullish()
  .transform((v) => v ?? null);

/** What every element has: its id and how it sits (alignment, visibility, entrance motion). */
const common = {
  id: z.uuid(),
  align: nullableEnum(ALIGNS),
  hideOn: nullableEnum(HIDE_ON),
  motion: nullableEnum(MOTIONS)
};

const element = <T extends ElementType, S extends z.ZodRawShape>(type: T, shape: S) =>
  z.object({ type: z.literal(type), ...common, ...shape });

export const headingElementSchema = element('heading', {
  text: text(160, 'Heading'),
  tag: z.enum(HEADING_TAGS, 'Choose a heading tag'),
  size: nullableEnum(HEADING_SIZES),
  colour: nullableEnum(TEXT_COLOURS)
});
export const eyebrowElementSchema = element('eyebrow', { text: text(60, 'Eyebrow') });
export const textElementSchema = element('text', { body: richTextSchema });
export const imageElementSchema = element('image', {
  image: mediaId,
  cut: z.enum(CUTS),
  tint: z.boolean(),
  ratio: z.enum(RATIOS),
  focal: z
    .object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) })
    .nullish()
    .transform((v) => v ?? null),
  caption: nullableText(160, 'Caption'),
  href: nullableHref
});
export const buttonElementSchema = element('button', {
  label: text(40, 'Button label'),
  href: hrefSchema,
  variant: z.enum(BUTTON_VARIANTS)
});
export const listElementSchema = element('list', {
  items: z
    .array(text(200, 'List item'))
    .min(1, 'Add at least one item')
    .max(CUSTOM_LIMITS.listItems, `A list holds at most ${CUSTOM_LIMITS.listItems} items`),
  style: z.enum(LIST_STYLES)
});
export const statElementSchema = element('stat', {
  value: text(24, 'Value'),
  label: text(80, 'Label')
});
export const quoteElementSchema = element('quote', {
  text: text(400, 'Quote'),
  cite: nullableText(120, 'Citation')
});
export const videoElementSchema = element('video', {
  url: z
    .string()
    .trim()
    .refine((url) => embedSource(url, 'video') !== null, 'Paste a YouTube or Vimeo link'),
  title: text(120, 'Video title')
});
export const embedElementSchema = element('embed', {
  url: z
    .string()
    .trim()
    .refine(
      (url) => embedSource(url, 'embed') !== null,
      'Paste a YouTube, Vimeo, Google Maps, Calendly or Typeform link'
    ),
  title: text(120, 'Embed title'),
  height: z.enum(EMBED_HEIGHTS)
});
export const arrowElementSchema = element('arrow', {
  direction: z.enum(ARROW_DIRECTIONS),
  length: z.enum(LENGTHS)
});
export const dividerElementSchema = element('divider', {});
export const spacerElementSchema = element('spacer', { size: z.enum(SPACER_SIZES) });
export const cardsElementSchema = element('cards', {
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  titleTag: nullableEnum(ITEM_TAGS),
  items: z
    .array(
      z.object({
        image: nullableMediaId,
        title: text(80, 'Card title'),
        text: nullableText(300, 'Card text'),
        href: nullableHref
      })
    )
    .min(1, 'Add at least one card')
    .max(CUSTOM_LIMITS.cards, `At most ${CUSTOM_LIMITS.cards} cards`)
});

export const customElementSchema = z.discriminatedUnion('type', [
  headingElementSchema,
  eyebrowElementSchema,
  textElementSchema,
  imageElementSchema,
  buttonElementSchema,
  listElementSchema,
  statElementSchema,
  quoteElementSchema,
  videoElementSchema,
  embedElementSchema,
  arrowElementSchema,
  dividerElementSchema,
  spacerElementSchema,
  cardsElementSchema
]);
export type CustomElement = z.infer<typeof customElementSchema>;

// ── Rows, columns, the section ────────────────────────────────────────────

export const customColumnSchema = z.object({
  id: z.uuid(),
  elements: z
    .array(customElementSchema)
    .max(
      CUSTOM_LIMITS.elementsPerColumn,
      `A column holds at most ${CUSTOM_LIMITS.elementsPerColumn} elements`
    )
});
export type CustomColumn = z.infer<typeof customColumnSchema>;

export const customRowSchema = z
  .object({
    id: z.uuid(),
    layout: z.enum(ROW_LAYOUT_KEYS, 'Choose a row layout'),
    gap: z.enum(SPACINGS),
    valign: z.enum(VALIGNS),
    phoneOrder: z.enum(['normal', 'reverse']),
    columns: z.array(customColumnSchema).min(1).max(4)
  })
  .refine((row) => row.columns.length === ROW_LAYOUTS[row.layout], {
    path: ['columns'],
    error: 'The row has a different number of columns than its layout'
  });
export type CustomRow = z.infer<typeof customRowSchema>;

export const customStyleSchema = z
  .object({
    background: z.enum(BACKGROUNDS),
    photo: nullableMediaId,
    spacing: z.enum(SPACINGS),
    width: z.enum(WIDTHS),
    align: z.enum(['start', 'center'])
  })
  .refine((style) => style.background !== 'photo' || style.photo !== null, {
    path: ['photo'],
    error: 'Choose the background photo'
  });
export type CustomStyle = z.infer<typeof customStyleSchema>;

/** A custom section's design options: only its jump-nav label (its Look covers the rest). */
const customDesign = designOf({});

export const customBlockSchema = z
  .object({
    /** A name for editors only (the builder's list and templates); never shown on the site. */
    name: nullableText(80, 'Name'),
    ...customDesign.shape,
    style: customStyleSchema,
    rows: z
      .array(customRowSchema)
      .max(CUSTOM_LIMITS.rows, `A custom section holds at most ${CUSTOM_LIMITS.rows} rows`)
  })
  .superRefine((block, ctx) => {
    const ids = new Set<string>();
    let elements = 0;
    for (const row of block.rows) {
      for (const id of [row.id, ...row.columns.map((c) => c.id)]) {
        if (ids.has(id)) ctx.addIssue({ code: 'custom', message: 'Two parts share an id' });
        ids.add(id);
      }
      for (const column of row.columns) {
        elements += column.elements.length;
        for (const el of column.elements) {
          if (ids.has(el.id)) ctx.addIssue({ code: 'custom', message: 'Two parts share an id' });
          ids.add(el.id);
        }
      }
    }
    if (elements > CUSTOM_LIMITS.elements) {
      ctx.addIssue({
        code: 'custom',
        path: ['rows'],
        message: `A custom section holds at most ${CUSTOM_LIMITS.elements} elements`
      });
    }
  });
export type CustomBlock = z.infer<typeof customBlockSchema>;

/** Every element of a custom section, in reading order. */
export function customElements(block: Pick<CustomBlock, 'rows'>): CustomElement[] {
  return block.rows.flatMap((row) => row.columns.flatMap((column) => column.elements));
}

// ── Admin forms (FieldDefs) ───────────────────────────────────────────────

const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

const ALIGN_LABELS = { start: 'Left', center: 'Centre', end: 'Right' } as const;

/** The placement fields every element shares. */
export const ELEMENT_COMMON_FIELDS: FieldDef[] = [
  {
    name: 'align',
    label: 'Alignment',
    type: 'select',
    half: true,
    emptyLabel: 'As the section',
    options: options(ALIGNS, ALIGN_LABELS)
  },
  {
    name: 'motion',
    label: 'Entrance',
    type: 'select',
    half: true,
    emptyLabel: 'As the section (fade)',
    options: options(MOTIONS, {
      none: 'None',
      fade: 'Fade in',
      rise: 'Rise',
      slide: 'Slide in',
      reveal: 'Reveal'
    })
  },
  {
    name: 'hideOn',
    label: 'Hide on',
    type: 'select',
    half: true,
    emptyLabel: 'Always shown',
    options: options(HIDE_ON, { phone: 'Phones', desktop: 'Desktop' })
  }
];

const linkItemFields: FieldDef[] = [
  { name: 'image', label: 'Image', type: 'media', half: true },
  { name: 'href', label: 'Link', type: 'href', half: true },
  { name: 'title', label: 'Title', type: 'text', required: true, max: 80 },
  { name: 'text', label: 'Text', type: 'textarea', max: 300 }
];

/** Each element's own fields, with its label for the add palette. */
export const ELEMENTS: Record<ElementType, { label: string; hint: string; fields: FieldDef[] }> = {
  heading: {
    label: 'Heading',
    hint: 'A title in the display serif',
    fields: [
      { name: 'text', label: 'Heading', type: 'text', required: true, max: 160 },
      {
        name: 'tag',
        label: 'Tag',
        type: 'select',
        required: true,
        half: true,
        default: 'h2',
        description: 'One H1 per page, then H2, H3… in order.',
        options: HEADING_TAGS.map((tag) => ({ value: tag, label: TAG_LABELS[tag] }))
      },
      {
        name: 'size',
        label: 'Size',
        type: 'select',
        half: true,
        emptyLabel: 'Large (section title)',
        options: HEADING_SIZES.map((size) => ({ value: size, label: SIZE_LABELS[size] }))
      },
      {
        name: 'colour',
        label: 'Colour',
        type: 'select',
        half: true,
        emptyLabel: 'Ink',
        options: options(TEXT_COLOURS, {
          ink: 'Ink',
          blue: 'Blue',
          deep: 'Deep blue',
          muted: 'Muted grey'
        })
      }
    ]
  },
  eyebrow: {
    label: 'Eyebrow',
    hint: 'A small uppercase label',
    fields: [{ name: 'text', label: 'Label', type: 'text', required: true, max: 60 }]
  },
  text: {
    label: 'Text',
    hint: 'Paragraphs, lists, links, tables',
    fields: [{ name: 'body', label: 'Text', type: 'richtext', required: true }]
  },
  image: {
    label: 'Image',
    hint: 'A photo with the site’s cut corners',
    fields: [
      { name: 'image', label: 'Image', type: 'media', required: true },
      {
        name: 'cut',
        label: 'Cut',
        type: 'select',
        required: true,
        half: true,
        default: 'a',
        options: options(CUTS, {
          a: 'Torn edge A',
          b: 'Torn edge B',
          c: 'Torn edge C',
          d: 'Torn edge D',
          none: 'Straight'
        })
      },
      {
        name: 'ratio',
        label: 'Shape',
        type: 'select',
        required: true,
        half: true,
        default: 'auto',
        options: options(RATIOS, {
          auto: 'As the photo',
          '1:1': 'Square',
          '4:3': 'Landscape 4:3',
          '16:9': 'Wide 16:9',
          '3:4': 'Portrait 3:4'
        })
      },
      { name: 'tint', label: 'Blue tint', type: 'toggle', half: true },
      { name: 'caption', label: 'Caption', type: 'text', max: 160 },
      { name: 'href', label: 'Link', type: 'href' },
      {
        name: 'focal',
        label: 'Focal point',
        type: 'group',
        nullable: true,
        description: 'Where the photo stays in view when it is cropped (0–100).',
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
      }
    ]
  },
  button: {
    label: 'Button',
    hint: 'A pill that links somewhere',
    fields: [
      { name: 'label', label: 'Label', type: 'text', required: true, max: 40, half: true },
      { name: 'href', label: 'Link', type: 'href', required: true, half: true },
      {
        name: 'variant',
        label: 'Style',
        type: 'select',
        required: true,
        half: true,
        default: 'solid',
        options: options(BUTTON_VARIANTS, {
          solid: 'Solid (ink)',
          outline: 'Outline',
          live: 'Blue (call to action)'
        })
      }
    ]
  },
  list: {
    label: 'List',
    hint: 'Bullets, ticks or numbers',
    fields: [
      {
        name: 'items',
        label: 'Items',
        type: 'tags',
        max: 200,
        maxItems: CUSTOM_LIMITS.listItems
      },
      {
        name: 'style',
        label: 'Style',
        type: 'select',
        required: true,
        half: true,
        default: 'bullet',
        options: options(LIST_STYLES, { bullet: 'Bullets', check: 'Ticks', number: 'Numbers' })
      }
    ]
  },
  stat: {
    label: 'Stat',
    hint: 'A big number and its label',
    fields: [
      { name: 'value', label: 'Value', type: 'text', required: true, max: 24, half: true },
      { name: 'label', label: 'Label', type: 'text', required: true, max: 80, half: true }
    ]
  },
  quote: {
    label: 'Quote',
    hint: 'A pull quote',
    fields: [
      { name: 'text', label: 'Quote', type: 'textarea', required: true, max: 400 },
      { name: 'cite', label: 'Who said it', type: 'text', max: 120 }
    ]
  },
  video: {
    label: 'Video',
    hint: 'YouTube or Vimeo',
    fields: [
      {
        name: 'url',
        label: 'Video link',
        type: 'text',
        required: true,
        max: 500,
        placeholder: 'https://www.youtube.com/watch?v=…'
      },
      {
        name: 'title',
        label: 'Title',
        type: 'text',
        required: true,
        max: 120,
        description: 'Read out by screen readers.'
      }
    ]
  },
  embed: {
    label: 'Embed',
    hint: 'Maps, Calendly, Typeform',
    fields: [
      {
        name: 'url',
        label: 'Link',
        type: 'text',
        required: true,
        max: 1000,
        description: 'Only Google Maps, Calendly, Typeform, YouTube and Vimeo links work.'
      },
      { name: 'title', label: 'Title', type: 'text', required: true, max: 120, half: true },
      {
        name: 'height',
        label: 'Height',
        type: 'select',
        required: true,
        half: true,
        default: 'medium',
        options: options(EMBED_HEIGHTS, { short: 'Short', medium: 'Medium', tall: 'Tall' })
      }
    ]
  },
  arrow: {
    label: 'Arrow',
    hint: 'The site’s paper arrow',
    fields: [
      {
        name: 'direction',
        label: 'Points',
        type: 'select',
        required: true,
        half: true,
        default: 'right',
        options: options(ARROW_DIRECTIONS, { down: 'Down', right: 'Right' })
      },
      {
        name: 'length',
        label: 'Length',
        type: 'select',
        required: true,
        half: true,
        default: 'medium',
        options: options(LENGTHS, { short: 'Short', medium: 'Medium', long: 'Long' })
      }
    ]
  },
  divider: { label: 'Divider', hint: 'A hairline rule', fields: [] },
  spacer: {
    label: 'Spacer',
    hint: 'Extra space',
    fields: [
      {
        name: 'size',
        label: 'Size',
        type: 'select',
        required: true,
        default: 'm',
        options: options(SPACER_SIZES, { s: 'Small', m: 'Medium', l: 'Large', xl: 'Extra large' })
      }
    ]
  },
  cards: {
    label: 'Cards',
    hint: 'A grid of linked cards',
    fields: [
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
        name: 'titleTag',
        label: 'Card title tag',
        type: 'select',
        half: true,
        emptyLabel: 'H3',
        options: ITEM_TAGS.map((tag) => ({ value: tag, label: TAG_LABELS[tag] }))
      },
      {
        name: 'items',
        label: 'Cards',
        type: 'list',
        itemLabel: 'Card',
        minItems: 1,
        maxItems: CUSTOM_LIMITS.cards,
        fields: linkItemFields
      }
    ]
  }
};

/** A row's fields in the builder's inspector. */
export const ROW_FIELDS: FieldDef[] = [
  {
    name: 'gap',
    label: 'Space between columns',
    type: 'select',
    required: true,
    half: true,
    default: 'normal',
    options: options(SPACINGS, { tight: 'Tight', normal: 'Normal', loose: 'Loose' })
  },
  {
    name: 'valign',
    label: 'Vertical alignment',
    type: 'select',
    required: true,
    half: true,
    default: 'start',
    options: options(VALIGNS, { start: 'Top', center: 'Middle', end: 'Bottom' })
  },
  {
    name: 'phoneOrder',
    label: 'On phones',
    type: 'select',
    required: true,
    half: true,
    default: 'normal',
    options: [
      { value: 'normal', label: 'Columns in order' },
      { value: 'reverse', label: 'Last column first' }
    ]
  }
];

/** The section's own fields (its look); its rows are edited in the builder. */
export const CUSTOM_SECTION_FIELDS: FieldDef[] = [
  {
    name: 'name',
    label: 'Name (for editors)',
    type: 'text',
    max: 80,
    description: 'Only shown here, to tell your custom sections apart.'
  },
  {
    name: 'style',
    label: 'Look',
    type: 'group',
    fields: [
      {
        name: 'background',
        label: 'Background',
        type: 'select',
        required: true,
        half: true,
        default: 'sheet',
        options: options(BACKGROUNDS, {
          ground: 'Grey ground (no sheet)',
          sheet: 'White sheet',
          sheet_alt: 'Pale blue sheet',
          navy: 'Navy sheet',
          photo: 'Photo'
        })
      },
      { name: 'photo', label: 'Background photo', type: 'media', half: true },
      {
        name: 'spacing',
        label: 'Spacing',
        type: 'select',
        required: true,
        half: true,
        default: 'normal',
        options: options(SPACINGS, { tight: 'Tight', normal: 'Normal', loose: 'Loose' })
      },
      {
        name: 'width',
        label: 'Width',
        type: 'select',
        required: true,
        half: true,
        default: 'normal',
        options: options(WIDTHS, {
          narrow: 'Narrow (reading)',
          normal: 'Normal',
          wide: 'Wide',
          full: 'Full width'
        })
      },
      {
        name: 'align',
        label: 'Alignment',
        type: 'select',
        required: true,
        half: true,
        default: 'start',
        options: [
          { value: 'start', label: 'Left' },
          { value: 'center', label: 'Centre' }
        ]
      }
    ]
  },
  customDesign.field
];

/** The heading defaults of a heading element's form, exported for the outline. */
export const headingElementTag = (value: unknown): HeadingTag =>
  typeof value === 'string' && (HEADING_TAGS as readonly string[]).includes(value)
    ? (value as HeadingTag)
    : 'h2';
export const headingElementSize = (value: unknown): HeadingSize | null =>
  typeof value === 'string' && (HEADING_SIZES as readonly string[]).includes(value)
    ? (value as HeadingSize)
    : null;
