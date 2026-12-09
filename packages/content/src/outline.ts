import { HEADING_TAGS, ITEM_TAGS, type HeadingTag } from './headings';

/*
 * A page's heading outline, worked out from its stored (or form-shaped) sections the same way the
 * website renders them (apps/web: page-sections, cms-page, catalog/detail):
 *
 * - When the first visible section is a hero, its headline is the h1; otherwise the page title is
 *   (rendered above the sections). A later hero is an h2.
 * - A section heading is an h2, and an item title (cards, rows, steps, tabs) an h3, unless the editor
 *   chose another tag (headingTag, itemTag). A heading set to a paragraph is not in the outline.
 * - Headings inside rich text (h2–h6) count too.
 * - A custom section adds its heading elements (their chosen tag), its card titles (h3 unless
 *   chosen) and the headings in its text elements, in reading order.
 *
 * Pure, so the admin's SEO checklist and the page builder's outline panel share it.
 */

export type OutlineTag = Exclude<HeadingTag, 'p'>;

export interface OutlineEntry {
  tag: OutlineTag;
  level: number;
  text: string;
  /** The section it comes from; null for the page title. */
  sectionId: string | null;
}

export interface OutlineProblems {
  h1Count: number;
  /** Each place a level is skipped, e.g. an h4 right after an h2. */
  skips: { from: OutlineTag | null; to: OutlineTag; text: string; sectionId: string | null }[];
}

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

const HEADING_SET = new Set<string>(HEADING_TAGS);
const ITEM_SET = new Set<string>(ITEM_TAGS);

/** The tag chosen in a stored or form value ('' and null mean as designed). */
const chosen = (value: unknown, allowed: Set<string>): HeadingTag | null =>
  typeof value === 'string' && allowed.has(value) ? (value as HeadingTag) : null;

/** Which field holds each block's heading. */
const HEADING_FIELD: Record<string, string> = { hero: 'headline' };
/** Blocks whose items have titles the site renders as headings, and where the items are. */
const ITEM_LISTS: Record<string, string> = {
  cards: 'items',
  highlights: 'items',
  process: 'steps',
  tabs: 'items',
  engagement: 'models',
  offices: 'offices'
};
/** The item field that holds an item's title, when it is not `title`. */
const ITEM_TITLE: Record<string, string> = { engagement: 'name', offices: 'city' };
/** Blocks with a rich-text body. */
const BODY_FIELD: Record<string, string> = { rich_text: 'body', text_media: 'body' };
/** Blocks whose items each have a rich-text body (every tab and accordion panel is rendered). */
const ITEM_BODIES: Record<string, string> = { tabs: 'items', accordion: 'items' };

function richTextHeadings(doc: unknown, sectionId: string, out: OutlineEntry[]) {
  if (!isObject(doc) || !isObject(doc.root)) return;
  const walk = (node: unknown, depth: number) => {
    if (!isObject(node) || depth > 12) return;
    if (node.type === 'heading') {
      const tag = typeof node.tag === 'string' && node.tag !== 'h1' ? node.tag : 'h2';
      if (/^h[2-6]$/.test(tag)) {
        out.push({ tag: tag as OutlineTag, level: Number(tag[1]), text: plain(node), sectionId });
      }
      return;
    }
    if (Array.isArray(node.children)) for (const child of node.children) walk(child, depth + 1);
  };
  walk(doc.root, 0);
}

function plain(node: Loose): string {
  if (node.type === 'text') return str(node.text);
  return Array.isArray(node.children)
    ? node.children.filter(isObject).map(plain).join('').trim()
    : '';
}

function push(out: OutlineEntry[], tag: HeadingTag, text: string, sectionId: string | null) {
  if (tag === 'p' || !text) return;
  out.push({ tag, level: Number(tag[1]), text, sectionId });
}

/** The headings of a custom section's elements, row by row, column by column. */
function customHeadings(data: Loose, sectionId: string | null, out: OutlineEntry[]) {
  const rows = Array.isArray(data.rows) ? data.rows.filter(isObject) : [];
  for (const row of rows) {
    const columns = Array.isArray(row.columns) ? row.columns.filter(isObject) : [];
    for (const column of columns) {
      const elements = Array.isArray(column.elements) ? column.elements.filter(isObject) : [];
      for (const element of elements) {
        if (element.type === 'heading') {
          push(out, chosen(element.tag, HEADING_SET) ?? 'h2', str(element.text), sectionId);
        } else if (element.type === 'cards' && Array.isArray(element.items)) {
          const tag = chosen(element.titleTag, ITEM_SET) ?? 'h3';
          for (const card of element.items)
            if (isObject(card)) push(out, tag, str(card.title), sectionId);
        } else if (element.type === 'text' && sectionId) {
          richTextHeadings(element.body, sectionId, out);
        }
      }
    }
  }
}

export function headingOutline({
  title,
  sections,
  templates
}: {
  title: string;
  sections: readonly unknown[] | null | undefined;
  /**
   * Each section template's stored section, by template id. A shared section counts as its
   * template's section, under the shared section's id, as the site renders it
   * (apps/web lib/section-templates.ts); without its template it adds nothing.
   */
  templates?: ReadonlyMap<string, unknown>;
}): OutlineEntry[] {
  const out: OutlineEntry[] = [];
  const visible = (sections ?? [])
    .map((section) => {
      if (!isObject(section) || section.type !== 'shared_section') return section;
      const templateId = isObject(section.data) ? section.data.templateId : undefined;
      const template = typeof templateId === 'string' ? templates?.get(templateId) : undefined;
      return isObject(template)
        ? {
            ...template,
            id: section.id,
            hidden: section.hidden === true || template.hidden === true
          }
        : null;
    })
    .filter((section): section is Loose => isObject(section) && section.hidden !== true);
  const startsWithHero = visible[0]?.type === 'hero';
  if (!startsWithHero) push(out, 'h1', str(title), null);

  visible.forEach((section, index) => {
    const type = String(section.type ?? '');
    const data = isObject(section.data) ? section.data : {};
    const id = typeof section.id === 'string' ? section.id : null;
    const fallback: HeadingTag = type === 'hero' && index === 0 ? 'h1' : 'h2';
    push(
      out,
      chosen(data.headingTag, HEADING_SET) ?? fallback,
      str(data[HEADING_FIELD[type] ?? 'heading']),
      id
    );
    const list = ITEM_LISTS[type];
    if (list && Array.isArray(data[list])) {
      const itemTag = chosen(data.itemTag, ITEM_SET) ?? 'h3';
      for (const item of data[list] as unknown[]) {
        if (!isObject(item)) continue;
        push(out, itemTag, str(item[ITEM_TITLE[type] ?? 'title']), id);
        if (ITEM_BODIES[type] && id) richTextHeadings(item.body, id, out);
      }
    }
    const body = BODY_FIELD[type];
    if (body && id) richTextHeadings(data[body], id, out);
    const bodies = list ? undefined : ITEM_BODIES[type];
    if (bodies && id && Array.isArray(data[bodies])) {
      for (const item of data[bodies] as unknown[]) {
        if (isObject(item)) richTextHeadings(item.body, id, out);
      }
    }
    if (type === 'custom') customHeadings(data, id, out);
  });
  return out;
}

/** How many h1s an outline has, and where it skips a level going down. */
export function outlineProblems(outline: readonly OutlineEntry[]): OutlineProblems {
  const skips: OutlineProblems['skips'] = [];
  let previous: OutlineEntry | null = null;
  for (const entry of outline) {
    const from = previous?.level ?? 0;
    if (entry.level > from + 1 && !(from === 0 && entry.level === 2)) {
      skips.push({
        from: previous?.tag ?? null,
        to: entry.tag,
        text: entry.text,
        sectionId: entry.sectionId
      });
    }
    previous = entry;
  }
  return { h1Count: outline.filter((entry) => entry.level === 1).length, skips };
}
