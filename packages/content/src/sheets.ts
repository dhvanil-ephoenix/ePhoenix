import { layoutOf, sectionDesign } from './design';

/** What the sheet logic reads of a section: its type and data (stored, form-shaped or rendered). */
export interface SheetSection {
  type: string;
  data: unknown;
}

const field = (section: SheetSection, key: string): unknown =>
  typeof section.data === 'object' && section.data !== null
    ? (section.data as Record<string, unknown>)[key]
    : undefined;

const customBackground = (section: SheetSection): unknown => {
  const style = field(section, 'style');
  return typeof style === 'object' && style !== null
    ? (style as Record<string, unknown>).background
    : undefined;
};

/**
 * How a page's sections sit on its sheets: each section is a square-cornered sheet on the grey
 * ground with a small gap around it, alternating two tones, so it is clear where one section ends
 * and the next begins. Sections that belong together share one sheet; a few keep their own look
 * and sit on the ground.
 */
export type SheetTone = 'a' | 'b' | 'dark';
export type SheetGroup =
  | { kind: 'bare'; index: number }
  | { kind: 'sheet'; tone: SheetTone; indexes: number[] };

/** The sheet tone an editor chose for a section (its Design: light, tint or dark), if any. */
function chosenTone(section: SheetSection): SheetTone | null {
  switch (sectionDesign(section.data).tone) {
    case 'light':
      return 'a';
    case 'tint':
      return 'b';
    case 'dark':
      return 'dark';
    default:
      return null;
  }
}

/** A call to action set beside the section before it (its "aside" layout). */
export function isAside(section: SheetSection | undefined): boolean {
  return section?.type === 'cta_banner' && layoutOf('cta_banner', section.data) === 'aside';
}

/**
 * Sections that carry their own look: the first screen, the blue case-study sheet (its carousel
 * layout sits on a sheet like any other), the jump-nav, and custom sections on the grey ground or
 * on their own navy or photo sheet.
 */
function isBare(section: SheetSection): boolean {
  if (section.type === 'hero' || section.type === 'jump_nav') return true;
  if (section.type === 'case_studies') return layoutOf('case_studies', section.data) === 'strips';
  if (section.type === 'custom') {
    const background = customBackground(section);
    return background === 'ground' || background === 'navy' || background === 'photo';
  }
  return (
    section.type === 'collection_grid' &&
    field(section, 'collection') === 'case_studies' &&
    layoutOf('collection_grid', section.data) === 'list'
  );
}

/** A section that continues the one before it on the same sheet. */
function joinsPrevious(section: SheetSection, previous: SheetSection | undefined): boolean {
  if (!previous) return false;
  // A call to action beside the section before it shares its sheet (when that has one).
  if (isAside(section)) return !isBare(previous) && !isAside(previous);
  // A chosen tone always starts its own sheet.
  if (chosenTone(section)) return false;
  // The figures under a section (stats without a heading of their own).
  if (section.type === 'stats' && !field(section, 'heading')) return true;
  // A run of notes reads as one ruled document; quotes one after another sit together.
  if (section.type === 'text_media' && previous.type === 'text_media') return true;
  return section.type === 'quote' && previous.type === 'quote';
}

/**
 * Groups the sections into sheets (in order), the tones alternating from `a`. A tone the editor
 * chose is kept, and the alternation goes on from it (after a dark sheet, the next is white).
 */
export function sheetGroups(sections: readonly SheetSection[]): SheetGroup[] {
  const groups: SheetGroup[] = [];
  let tone: 'a' | 'b' = 'b';
  sections.forEach((section, index) => {
    if (isBare(section)) {
      groups.push({ kind: 'bare', index });
      return;
    }
    const last = groups.at(-1);
    if (last?.kind === 'sheet' && joinsPrevious(section, sections[index - 1])) {
      last.indexes.push(index);
      return;
    }
    // A custom section's sheet is the tone its editor chose; the alternation goes on from it.
    const chosen = chosenTone(section);
    if (chosen) {
      groups.push({ kind: 'sheet', tone: chosen, indexes: [index] });
      tone = chosen === 'a' ? 'a' : 'b';
      return;
    }
    if (section.type === 'custom') tone = customBackground(section) === 'sheet_alt' ? 'b' : 'a';
    else tone = tone === 'a' ? 'b' : 'a';
    groups.push({ kind: 'sheet', tone, indexes: [index] });
  });
  return groups;
}
