import { customElements } from '@ephoenix/content';
import { isBlockType, sectionSchema, type Section } from '@ephoenix/content';
import { LOCAL_BLOCK_TYPES, localSectionSchema, type LocalSection } from './local-blocks';

/** A section the web can render: a shared block, or a Phase 3 block from the local mirrors. */
export type PageSection = Section | LocalSection;

export type SkipReason = 'hidden' | 'unknown' | 'invalid';

/**
 * The sections of a page that should render, in order. Hidden sections are dropped quietly;
 * unknown types and data that fail the block schema are logged and dropped, so one bad block can
 * never break the page.
 */
export function renderableSections(
  raw: readonly unknown[],
  log: (reason: SkipReason, detail: string) => void = defaultLog
): PageSection[] {
  const out: PageSection[] = [];
  raw.forEach((section, index) => {
    const head = (typeof section === 'object' && section !== null ? section : {}) as {
      type?: unknown;
      hidden?: unknown;
    };
    if (head.hidden === true) return;
    const shared = typeof head.type === 'string' && isBlockType(head.type);
    const local = typeof head.type === 'string' && !shared && LOCAL_BLOCK_TYPES.has(head.type);
    if (!shared && !local) {
      log('unknown', `section ${index}: type ${JSON.stringify(head.type)}`);
      return;
    }
    const parsed = shared
      ? sectionSchema.safeParse(section)
      : localSectionSchema.safeParse(section);
    if (!parsed.success) {
      log(
        'invalid',
        `section ${index} (${head.type}): ${parsed.error.issues[0]?.message ?? 'bad data'}`
      );
      return;
    }
    if (parsed.data.hidden) return;
    out.push(parsed.data);
  });
  return out;
}

function defaultLog(reason: SkipReason, detail: string) {
  console.error(`[blocks] skipped ${reason} ${detail}`);
}

/** Media ids referenced directly by blocks (hero image, card images, text-media image). */
export function sectionMediaIds(sections: readonly PageSection[]): string[] {
  const ids: string[] = [];
  for (const section of sections) {
    switch (section.type) {
      case 'hero':
        ids.push(section.data.image);
        for (const slide of section.data.slides) ids.push(slide.image);
        break;
      case 'cards':
        for (const item of section.data.items) if (item.image) ids.push(item.image);
        break;
      case 'text_media':
      case 'cta_banner':
      case 'accordion':
        if (section.data.image) ids.push(section.data.image);
        break;
      case 'tabs':
        for (const item of section.data.items) {
          if (item.image) ids.push(item.image);
          if (item.icon) ids.push(item.icon);
        }
        break;
      case 'tech_stack':
        for (const group of section.data.groups) if (group.icon) ids.push(group.icon);
        break;
      case 'custom':
        if (section.data.style.photo) ids.push(section.data.style.photo);
        for (const el of customElements(section.data)) {
          if (el.type === 'image') ids.push(el.image);
          else if (el.type === 'cards')
            for (const card of el.items) if (card.image) ids.push(card.image);
        }
        break;
      default:
        break;
    }
  }
  return ids;
}

/** A DOM-safe id for a section heading. */
export function headingIdFor(section: Pick<PageSection, 'id'>, index: number): string {
  const safe = String(section.id)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 40);
  return `s-${safe || index}`;
}

/** True when FAQ blocks make up at least half of the rendered sections. */
export function isMainlyFaq(sections: readonly PageSection[]): boolean {
  if (!sections.length) return false;
  const faqs = sections.filter((section) => section.type === 'faq').length;
  return faqs > 0 && faqs * 2 >= sections.length;
}
