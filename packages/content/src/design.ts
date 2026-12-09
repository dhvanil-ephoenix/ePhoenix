import { z } from 'zod';
import type { FieldDef } from './fields';
import { optionalEnum } from './headings';

/*
 * A section's design options, kept in its data as `design`: the panel's tone, the spacing around
 * it, how its heading sits, a label for the page's jump-nav, and the block's own layout. Every
 * option is optional and null means "as designed", so stored pages look as they did before.
 *
 * The same lists are checked in the database (migration section_design) and read by the website
 * (apps/web components/blocks/design.ts).
 */

export const TONES = ['light', 'tint', 'dark'] as const;
export type Tone = (typeof TONES)[number];
export const DESIGN_SPACINGS = ['compact', 'normal', 'roomy'] as const;
export type DesignSpacing = (typeof DESIGN_SPACINGS)[number];
export const HEAD_LAYOUTS = ['split', 'stacked'] as const;
export type HeadLayout = (typeof HEAD_LAYOUTS)[number];

/** The longest jump-nav label. */
export const NAV_LABEL_MAX = 40;

/** Each block's layouts: the first is how the block looked before layouts existed. */
export const BLOCK_LAYOUTS = {
  cards: ['grid', 'carousel', 'expand', 'bento'],
  process: ['rows', 'columns'],
  highlights: ['dial', 'columns'],
  text_media: ['inset', 'bleed'],
  testimonials: ['track', 'carousel'],
  case_studies: ['strips', 'carousel', 'showcase'],
  collection_grid: ['list', 'carousel', 'cards', 'gallery'],
  logo_wall: ['marquee', 'grid', 'captioned'],
  cta_banner: ['poster', 'band', 'media', 'aside'],
  tabs: ['vertical', 'horizontal', 'stack'],
  accordion: ['split', 'stacked'],
  jump_nav: ['rail', 'bar'],
  stats: ['grid', 'split'],
  hero: ['standard', 'panels']
} as const satisfies Record<string, readonly [string, ...string[]]>;
export type LayoutBlock = keyof typeof BLOCK_LAYOUTS;
export type BlockLayout<T extends LayoutBlock> = (typeof BLOCK_LAYOUTS)[T][number];

export const LAYOUT_LABELS: Record<string, string> = {
  grid: 'Grid',
  carousel: 'Carousel',
  expand: 'Open with +',
  bento: 'Bento',
  rows: 'Rows',
  columns: 'Columns',
  dial: 'Dial',
  inset: 'Inset image',
  bleed: 'Image to the edge',
  track: 'Sliding track',
  strips: 'Strips',
  list: 'List',
  marquee: 'Moving band',
  captioned: 'Grid with names',
  poster: 'Poster with form',
  band: 'Slim band',
  media: 'With image',
  aside: 'Beside the section above',
  vertical: 'Tabs on the left',
  horizontal: 'Tabs on top',
  split: 'Heading beside',
  stacked: 'Heading above',
  rail: 'Side rail',
  bar: 'Bar under the header',
  cards: 'Cards',
  stack: 'Stacked cards',
  gallery: 'Gallery',
  standard: 'Standard',
  panels: 'Photo panels',
  showcase: 'Showcase'
};

const TONE_LABELS: Record<Tone, string> = {
  light: 'Light',
  tint: 'Tint',
  dark: 'Dark'
};
const SPACING_LABELS: Record<DesignSpacing, string> = {
  compact: 'Compact',
  normal: 'Normal',
  roomy: 'Roomy'
};
const HEAD_LABELS: Record<HeadLayout, string> = {
  split: 'Beside',
  stacked: 'Above'
};

/** Which design options a block offers. */
export interface DesignSpec {
  /** Light, tinted or dark panel (blocks drawn on the shared panels). */
  tone?: boolean;
  spacing?: boolean;
  /** Heading beside or above its intro (blocks with the shared section head). */
  head?: boolean;
  /** The block's layouts (BLOCK_LAYOUTS). */
  layouts?: readonly [string, ...string[]];
  /**
   * The empty layout choice's label when "as designed" is not simply the first layout (the logo
   * wall: a band on the home page, a grid elsewhere). Then every layout is offered and kept;
   * otherwise the first layout is the empty choice and a stored first layout reads as null.
   */
  autoLayout?: string;
  /** Offer a jump-nav label (default true; the jump-nav itself has none). */
  anchor?: boolean;
}

/** The stored `design` value of a block offering `spec` (null or missing: as designed). */
export function designSchema(spec: DesignSpec) {
  return z
    .object({
      ...(spec.tone ? { tone: optionalEnum(TONES, 'tone') } : {}),
      ...(spec.spacing ? { spacing: optionalEnum(DESIGN_SPACINGS, 'spacing') } : {}),
      ...(spec.head ? { head: optionalEnum(HEAD_LAYOUTS, 'heading layout') } : {}),
      ...(spec.layouts ? { layout: layoutSchema(spec.layouts, spec.autoLayout) } : {}),
      ...(spec.anchor === false
        ? {}
        : {
            navLabel: z
              .string()
              .trim()
              .max(NAV_LABEL_MAX, `The jump-nav label must be ${NAV_LABEL_MAX} characters or fewer`)
              .nullish()
              .transform((v) => v || null)
          })
    })
    .nullish();
}

const choices = <T extends string>(values: readonly T[], labels: Record<string, string>) =>
  values.map((value) => ({ value, label: labels[value] ?? value }));

/** A block's layout: one of its own; the first (as designed) reads as null unless `auto`. */
const layoutSchema = (layouts: readonly [string, ...string[]], auto: string | undefined) =>
  optionalEnum(layouts, 'layout').transform((v) => (v === layouts[0] && !auto ? null : v));

/** The admin's Design group for a block offering `spec`. */
export function designField(spec: DesignSpec): FieldDef {
  const fields: FieldDef[] = [];
  if (spec.layouts) {
    fields.push({
      name: 'layout',
      label: 'Layout',
      type: 'select',
      display: 'segmented',
      emptyLabel: spec.autoLayout ?? LAYOUT_LABELS[spec.layouts[0]] ?? spec.layouts[0],
      options: choices(spec.autoLayout ? spec.layouts : spec.layouts.slice(1), LAYOUT_LABELS),
      // A section saved with its first layout (before it became the empty choice) loads as that.
      ...(spec.autoLayout ? {} : { emptyValues: [spec.layouts[0]] })
    });
  }
  if (spec.tone) {
    fields.push({
      name: 'tone',
      label: 'Background',
      type: 'select',
      display: 'segmented',
      emptyLabel: 'Auto',
      description: 'Auto alternates white and pale blue panels down the page.',
      options: choices(TONES, TONE_LABELS)
    });
  }
  if (spec.spacing) {
    fields.push({
      name: 'spacing',
      label: 'Spacing',
      type: 'select',
      display: 'segmented',
      emptyLabel: 'As designed',
      options: choices(DESIGN_SPACINGS, SPACING_LABELS)
    });
  }
  if (spec.head) {
    fields.push({
      name: 'head',
      label: 'Heading',
      type: 'select',
      display: 'segmented',
      emptyLabel: 'As designed',
      description: 'Beside: the heading on the left, the intro on the right.',
      options: choices(HEAD_LAYOUTS, HEAD_LABELS)
    });
  }
  if (spec.anchor !== false)
    fields.push({
      name: 'navLabel',
      label: 'Jump-nav label',
      type: 'text',
      max: NAV_LABEL_MAX,
      placeholder: 'e.g. Industries',
      description: 'Lists this section in the page’s jump-nav, and gives it a link (#industries).'
    });
  return { name: 'design', label: 'Design', type: 'group', fields };
}

/** A block's design options: its stored shape (spread into the schema) and its Design field. */
export function designOf(spec: DesignSpec) {
  return { shape: { design: designSchema(spec) }, field: designField(spec) };
}

// ── Reading ───────────────────────────────────────────────────────────────

/** A section's design, read from any stored or parsed data (unknown values are dropped). */
export interface SectionDesign {
  tone: Tone | null;
  spacing: DesignSpacing | null;
  head: HeadLayout | null;
  layout: string | null;
  navLabel: string | null;
}

const pick = <T extends string>(value: unknown, allowed: readonly T[]): T | null =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null;

export function sectionDesign(data: unknown): SectionDesign {
  const raw =
    typeof data === 'object' && data !== null && 'design' in data
      ? (data as { design: unknown }).design
      : null;
  const d = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const label = typeof d.navLabel === 'string' ? d.navLabel.trim() : '';
  return {
    tone: pick(d.tone, TONES),
    spacing: pick(d.spacing, DESIGN_SPACINGS),
    head: pick(d.head, HEAD_LAYOUTS),
    layout: typeof d.layout === 'string' && d.layout ? d.layout : null,
    navLabel: label || null
  };
}

/** A block's layout, or its first (original) layout when none is chosen or it is unknown. */
export function layoutOf<T extends LayoutBlock>(type: T, data: unknown): BlockLayout<T> {
  const chosen = sectionDesign(data).layout;
  const list: readonly string[] = BLOCK_LAYOUTS[type];
  return (chosen && list.includes(chosen) ? chosen : list[0]) as BlockLayout<T>;
}

/** "Our services" → "our-services": a section's anchor from its jump-nav label. */
export function anchorSlug(label: string): string {
  return (
    label
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'section'
  );
}
