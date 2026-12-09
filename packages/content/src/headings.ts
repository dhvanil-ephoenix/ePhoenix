import { z } from 'zod';
import type { FieldDef } from './fields';

/*
 * Heading tags and sizes an editor chooses: the tag carries the page's structure (SEO, screen
 * readers), the size only the look. Used by the page blocks (blocks.ts) and the custom section
 * elements (custom.ts).
 */

export const HEADING_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p'] as const;
export type HeadingTag = (typeof HEADING_TAGS)[number];
export const ITEM_TAGS = ['h2', 'h3', 'h4', 'h5', 'h6', 'p'] as const;
export type ItemTag = (typeof ITEM_TAGS)[number];
export const HEADING_SIZES = ['display', 'large', 'medium', 'small'] as const;
export type HeadingSize = (typeof HEADING_SIZES)[number];

/** An optional enum: a missing key stays missing and null stays null (both mean as designed). */
export const optionalEnum = <T extends readonly [string, ...string[]]>(values: T, label: string) =>
  z.enum(values, `Choose a valid ${label}`).nullish();

/** The heading's tag and size (null: as designed). */
export const headingStyleShape = {
  headingTag: optionalEnum(HEADING_TAGS, 'heading tag'),
  headingSize: optionalEnum(HEADING_SIZES, 'heading size')
};
/** The tag of each item's title (null: as designed, h3). */
export const itemTagShape = { itemTag: optionalEnum(ITEM_TAGS, 'item title tag') };

export const TAG_LABELS: Record<HeadingTag, string> = {
  h1: 'H1 · the page title',
  h2: 'H2 · a section',
  h3: 'H3 · a sub-section',
  h4: 'H4',
  h5: 'H5',
  h6: 'H6',
  p: 'Paragraph (not a heading)'
};
export const SIZE_LABELS: Record<HeadingSize, string> = {
  display: 'Display · the hero size',
  large: 'Large · a section title',
  medium: 'Medium · a card title',
  small: 'Small · an uppercase label'
};

export const headingTagField = (label: string): FieldDef => ({
  name: 'headingTag',
  label,
  type: 'select',
  half: true,
  emptyLabel: 'As designed',
  description: 'The HTML tag: one H1 per page, then H2, H3… in order.',
  options: HEADING_TAGS.map((tag) => ({ value: tag, label: TAG_LABELS[tag] }))
});
export const headingSizeField = (label: string): FieldDef => ({
  name: 'headingSize',
  label,
  type: 'select',
  half: true,
  emptyLabel: 'As designed',
  description: 'Only the look; it does not change the tag.',
  options: HEADING_SIZES.map((size) => ({ value: size, label: SIZE_LABELS[size] }))
});
export const ITEM_TAG: FieldDef = {
  name: 'itemTag',
  label: 'Item title tag',
  type: 'select',
  half: true,
  emptyLabel: 'As designed (H3)',
  options: ITEM_TAGS.map((tag) => ({ value: tag, label: TAG_LABELS[tag] }))
};
