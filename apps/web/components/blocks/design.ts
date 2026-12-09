import { anchorSlug, sectionDesign, type SectionDesign } from '@ephoenix/content';
import type { PageSection } from './sections';

/*
 * A section's design options (packages/content design.ts) as the site renders them: the tone picks
 * its sheet (sheets.ts); spacing, heading layout and layout are attributes on a wrapper around the
 * section (styles/halyard/design.css); the jump-nav label gives it an anchor. A section with no
 * options renders exactly as before, with no wrapper.
 */

export type { SectionDesign };

export const designOfSection = (section: PageSection): SectionDesign => sectionDesign(section.data);

/** Each labelled section's anchor (its slugged jump-nav label, made unique on the page), by id. */
export function sectionAnchors(sections: readonly PageSection[]): Map<string, string> {
  const anchors = new Map<string, string>();
  const used = new Set<string>();
  for (const section of sections) {
    const label = designOfSection(section).navLabel;
    if (!label) continue;
    const base = anchorSlug(label);
    let anchor = base;
    for (let n = 2; used.has(anchor); n++) anchor = `${base}-${n}`;
    used.add(anchor);
    anchors.set(section.id, anchor);
  }
  return anchors;
}

/** The wrapper's attributes, or null when the section needs no wrapper. */
export function blockAttrs(
  section: PageSection,
  anchor: string | undefined
): Record<string, string> | null {
  const design = designOfSection(section);
  const attrs: Record<string, string> = {};
  if (anchor) attrs.id = anchor;
  if (design.spacing) attrs['data-spacing'] = design.spacing;
  if (design.head) attrs['data-head'] = design.head;
  if (design.layout) attrs['data-layout'] = design.layout;
  return Object.keys(attrs).length ? attrs : null;
}
