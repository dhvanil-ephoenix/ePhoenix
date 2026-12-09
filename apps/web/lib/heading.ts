import type { HeadingSize, HeadingTag, ItemTag } from '@ephoenix/content';

/**
 * The heading choices an editor makes on a section (packages/content headingStyleShape,
 * itemTagShape): the HTML tag of its heading and of its items' titles, and the heading's size.
 * Missing or null means as designed.
 */
export interface HeadingChoice {
  headingTag?: HeadingTag | null;
  headingSize?: HeadingSize | null;
  itemTag?: ItemTag | null;
}

/**
 * Props for a section heading: the tag (the editor's, else the scene's own) and, when the editor
 * chose a size, `data-heading-size`, which styles/halyard/choices.css turns into that size on the
 * theme's type scale whatever the scene's own title size is.
 */
export function headingProps(
  choice: HeadingChoice | null | undefined,
  fallback: HeadingTag
): { as: HeadingTag; 'data-heading-size'?: HeadingSize } {
  const size = choice?.headingSize ?? undefined;
  return size
    ? { as: choice?.headingTag ?? fallback, 'data-heading-size': size }
    : { as: choice?.headingTag ?? fallback };
}

/** The tag of a section's item titles (cards, rows, steps…): the editor's, else h3. */
export function itemTagOf(choice: HeadingChoice | null | undefined, fallback: ItemTag = 'h3') {
  return choice?.itemTag ?? fallback;
}
