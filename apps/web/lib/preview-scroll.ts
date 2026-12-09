/*
 * Where a reader is on a previewed page, in terms another device can use. Each device lays the
 * page out at a different height, so a pixel offset means nothing across them; a section and how
 * far into it (0–1) does. A section here spans from its top to the next section's top (the last
 * one to the end of the scroll range), so the parts between labelled sections are covered too.
 */

/** A section's id and where its top is on the page (document coordinates). */
export interface SectionMark {
  id: string;
  top: number;
}

export interface ScrollPlace {
  /** The section the viewport's top is in, or null above the first one. */
  sectionId: string | null;
  fraction: number;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(Math.max(n, 0), 1) : 0);

/** The place for scroll position `y`; `end` is the largest scroll position. */
export function placeAt(y: number, marks: readonly SectionMark[], end: number): ScrollPlace {
  let index = -1;
  for (let i = 0; i < marks.length; i++) if (marks[i]!.top <= y + 1) index = i;
  if (index < 0) {
    const first = marks[0]?.top ?? end;
    return { sectionId: null, fraction: clamp01(first > 0 ? y / first : 0) };
  }
  const mark = marks[index]!;
  const stop = Math.max(marks[index + 1]?.top ?? end, mark.top + 1);
  return { sectionId: mark.id, fraction: clamp01((y - mark.top) / (stop - mark.top)) };
}

/** The scroll position for `place` on this layout (null when its section is not here). */
export function scrollFor(
  place: ScrollPlace,
  marks: readonly SectionMark[],
  end: number
): number | null {
  const fraction = clamp01(place.fraction);
  if (place.sectionId === null) return Math.min((marks[0]?.top ?? end) * fraction, end);
  const index = marks.findIndex((mark) => mark.id === place.sectionId);
  if (index < 0) return null;
  const mark = marks[index]!;
  const stop = Math.max(marks[index + 1]?.top ?? end, mark.top);
  return Math.min(mark.top + (stop - mark.top) * fraction, end);
}

/** The live preview's mark on each section's wrapper (PageSections `markSections`): its id. */
const MARK = 'data-edit-section';

/** An element's box: its first child's when it lays out none of its own (display: contents). */
function boxOf(el: Element): Element {
  const view = el.ownerDocument.defaultView;
  return view && view.getComputedStyle(el).display === 'contents'
    ? (el.firstElementChild ?? el)
    : el;
}

/** A section heading's block: its closest `[data-8b-section]`, else `<section>`, else itself. */
const blockOf = (heading: Element): Element =>
  heading.closest('[data-8b-section]') ?? heading.closest('section') ?? heading;

/**
 * The page's sections. The live preview marks every section (data-edit-section); elsewhere they
 * are found by their headings: a section's heading id is `s-<section id>` (headingIdFor), and its
 * block is the heading's closest `[data-8b-section]` (or `<section>`).
 */
export function sectionMarks(doc: Document): SectionMark[] {
  const scrollY = doc.defaultView?.scrollY ?? 0;
  const marked = [...doc.querySelectorAll(`main [${MARK}]`)];
  if (marked.length)
    return marked
      .map((el) => ({
        id: el.getAttribute(MARK)!,
        top: boxOf(el).getBoundingClientRect().top + scrollY
      }))
      .sort((a, b) => a.top - b.top);
  const marks: SectionMark[] = [];
  const seen = new Set<Element>();
  for (const heading of doc.querySelectorAll('main [id^="s-"]')) {
    const block = blockOf(heading);
    if (seen.has(block)) continue;
    seen.add(block);
    const top = block.getBoundingClientRect().top + (doc.defaultView?.scrollY ?? 0);
    marks.push({ id: heading.id.slice(2), top });
  }
  return marks.sort((a, b) => a.top - b.top);
}

/**
 * The section (by id) an element is in: its marked wrapper's, else the nearest block around it
 * that owns a section heading.
 */
export function sectionOf(element: Element): string | null {
  const marked = element.closest(`main [${MARK}]`);
  if (marked) return marked.getAttribute(MARK);
  for (let el: Element | null = element; el && el.tagName !== 'MAIN'; el = el.parentElement) {
    for (const heading of el.querySelectorAll('[id^="s-"]'))
      if (blockOf(heading) === el) return heading.id.slice(2);
  }
  return null;
}
