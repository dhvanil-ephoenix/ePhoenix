import { BLOCK_LAYOUTS, layoutOf, sectionDesign, type LayoutBlock } from '../design';
import { headingOutline, outlineProblems } from '../outline';
import { richTextToPlain } from '../richtext';
import { sheetGroups } from '../sheets';
import { BLOCK_GUIDE, type Range } from './blocks';

/*
 * checkPage: a page's sections against the guide (./blocks.ts, ./page.ts). It finds what can be
 * measured: a block used for content another block is made for, a page with no rhythm, a section
 * whose two sides cannot end together, headings out of order, and text taken over from the site a
 * page was modelled on. Pure, so the MCP (check_page) and tests share it.
 *
 * "fix" is a rule break the page should not ship with; "consider" is a judgement call.
 */

export type FindingSeverity = 'fix' | 'consider';

export type FindingRule =
  | 'block-choice'
  | 'per-page'
  | 'repeat'
  | 'flat'
  | 'tone'
  | 'opening'
  | 'closing'
  | 'length'
  | 'empty-side'
  | 'uneven'
  | 'row-fill'
  | 'budget'
  | 'headings'
  | 'missing'
  | 'placeholder'
  | 'source-name';

export interface Finding {
  rule: FindingRule;
  severity: FindingSeverity;
  /** The section it is about (null: the page as a whole). */
  sectionId: string | null;
  /** Its position among the visible sections, from 1 (null: the page as a whole). */
  position: number | null;
  type: string | null;
  message: string;
  suggestion: string;
}

export interface CheckOptions {
  /** The page title (its h1 when the page does not start with a hero). */
  title?: string;
  /**
   * The page this one was modelled on. Its site's name (from the address) must not appear in the
   * page; nothing of it is kept.
   */
  sourceUrl?: string | null;
}

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

interface Visible {
  id: string;
  type: string;
  data: Loose;
  position: number;
}

/** Plain text of a field: a string, or a rich-text document. */
const plain = (value: unknown): string =>
  typeof value === 'string' ? value : richTextToPlain(value);
const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);
const wordsOf = (value: unknown) => wordCount(plain(value));

const within = (n: number, [min, max]: Range) => n >= min && n <= max;
const range = ([min, max]: Range) => `${min}–${max}`;

/** The fewest words a sibling must have before "2× longer" counts, so short labels do not trip it. */
const UNEVEN_MIN_GAP = 15;
const HEAD_INTRO_MAX = 45;
const FLAT_AT = 6;
const LONG_PAGE = 14;
const FOURS = new Set([2, 3, 4, 6, 8]);
/** A heading about logos: these belong in a logo_wall. */
const LOGO_TOPIC =
  /\b(awards?|certifications?|certified|accreditations?|partners(hips)?|recognition)\b/i;
const PLACEHOLDER = /\b(lorem ipsum|todo|tbd|placeholder|xxx+)\b|\[(?:insert|add|your)[^\]]*\]/i;

/** Blocks with a section head whose intro sits beside the heading (Design → head). */
const HEAD_BLOCKS = new Set([
  'cards',
  'process',
  'tabs',
  'logo_wall',
  'collection_grid',
  'comparison',
  'engagement',
  'tech_stack',
  'offices'
]);

const hasLink = (value: unknown, prefix: string) =>
  isObject(value) && typeof value.href === 'string' && value.href.startsWith(prefix);

/** The site's own name from an address: "https://www.example.co.uk/x" → "example". */
export function sourceName(url: string | null | undefined): string | null {
  if (!url) return null;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  const labels = host.replace(/^www\./, '').split('.');
  if (labels.length < 2) return null;
  // A two-part ending (co.uk, com.au): the name is the label before it.
  const short = labels.at(-2)!;
  const name = labels.length > 2 && short.length <= 3 ? labels.at(-3)! : short;
  return name.length >= 3 ? name : null;
}

/** Every string in a value (plain text and rich text alike), with where it is. */
function strings(value: unknown, path: string, out: { path: string; text: string }[]) {
  if (typeof value === 'string') {
    out.push({ path, text: value });
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => strings(item, `${path}[${i}]`, out));
  } else if (isObject(value)) {
    if ('root' in value) {
      out.push({ path, text: richTextToPlain(value) });
      return;
    }
    for (const [key, item] of Object.entries(value)) {
      if (key === 'design' || key === 'image' || key.endsWith('Id') || key.endsWith('Ids'))
        continue;
      strings(item, path ? `${path}.${key}` : key, out);
    }
  }
}

export function checkPage(sections: readonly unknown[], options: CheckOptions = {}): Finding[] {
  const findings: Finding[] = [];
  const visible: Visible[] = sections
    .filter((s): s is Loose => isObject(s) && s.hidden !== true && typeof s.type === 'string')
    .map((s, i) => ({
      id: str(s.id),
      type: s.type as string,
      data: isObject(s.data) ? s.data : {},
      position: i + 1
    }));

  const add = (
    section: Visible | null,
    rule: FindingRule,
    severity: FindingSeverity,
    message: string,
    suggestion: string
  ) =>
    findings.push({
      rule,
      severity,
      sectionId: section?.id ?? null,
      position: section?.position ?? null,
      type: section?.type ?? null,
      message,
      suggestion
    });

  // ── The page ──────────────────────────────────────────────────────────
  const first = visible[0];
  if (first && first.type !== 'hero') {
    add(
      first,
      'opening',
      'consider',
      'The page does not start with a hero.',
      'Start with a hero: its headline is the h1.'
    );
  }
  const last = visible.at(-1);
  if (last && visible.length >= 4 && last.type !== 'lead_form' && last.type !== 'cta_banner') {
    add(
      last,
      'closing',
      'consider',
      'The page does not end with a call to action.',
      'End with a lead_form or a cta_banner.'
    );
  }
  if (visible.length > LONG_PAGE) {
    add(
      null,
      'length',
      'consider',
      `The page has ${visible.length} sections.`,
      'A page reads best at 7–12: merge sections that repeat a point and drop the ones with nothing of ours to say.'
    );
  }

  // At most N of a block per page.
  const seen = new Map<string, number>();
  for (const section of visible) {
    const n = (seen.get(section.type) ?? 0) + 1;
    seen.set(section.type, n);
    const max = BLOCK_GUIDE[section.type as keyof typeof BLOCK_GUIDE]?.perPage;
    if (max && n > max) {
      add(
        section,
        'per-page',
        'fix',
        `A second ${section.type} section (at most ${max} per page).`,
        `Merge it into the first ${section.type} section and remove this one.`
      );
    }
  }

  // The same block twice in a row (text_media and quote join on purpose).
  visible.forEach((section, i) => {
    const before = visible[i - 1];
    if (
      before &&
      before.type === section.type &&
      section.type !== 'text_media' &&
      section.type !== 'quote'
    ) {
      add(
        section,
        'repeat',
        'fix',
        `Two ${section.type} sections in a row.`,
        'Merge them, or put a different block between them.'
      );
    }
  });

  // Rhythm: a dark band or a feature sheet now and then.
  const groups = sheetGroups(visible);
  const feature = groups.some(
    (g) =>
      (g.kind === 'sheet' && g.tone === 'dark') ||
      (g.kind === 'bare' && !['hero', 'jump_nav'].includes(visible[g.index]?.type ?? 'hero'))
  );
  if (visible.length >= FLAT_AT && !feature) {
    add(
      null,
      'flat',
      'fix',
      'The page has no dark section and no feature band, so every section looks the same.',
      'Set design.tone dark on one section every 4–6 (a key message, a cta_banner band, the stats), or use case_studies strips.'
    );
  }
  visible.forEach((section, i) => {
    const before = visible[i - 1];
    const tone = sectionDesign(section.data).tone;
    if (before && tone && sectionDesign(before.data).tone === tone) {
      add(
        section,
        'tone',
        'consider',
        `This section and the one before it are both ${tone}, so they read as one.`,
        'Leave one of them null, or give it another tone.'
      );
    }
  });

  // ── Headings ──────────────────────────────────────────────────────────
  const problems = outlineProblems(
    headingOutline({ title: options.title ?? '', sections: visible.map(toStored) })
  );
  if (problems.h1Count > 1) {
    add(
      null,
      'headings',
      'fix',
      `The page has ${problems.h1Count} h1 headings.`,
      "Keep one h1, the hero's headline; set the others to h2."
    );
  }
  for (const skip of problems.skips) {
    const section = visible.find((s) => s.id === skip.sectionId) ?? null;
    add(
      section,
      'headings',
      'fix',
      `"${skip.text}" is an ${skip.to} right after an ${skip.from ?? 'h1'}: a level is skipped.`,
      'Leave headingTag and itemTag null (h2 for sections, h3 for items) unless there is a reason.'
    );
  }

  // ── Each section ──────────────────────────────────────────────────────
  visible.forEach((section, i) => checkSection(section, visible[i - 1], add));

  // ── Text ──────────────────────────────────────────────────────────────
  const name = sourceName(options.sourceUrl);
  const nameAt = name
    ? new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
    : null;
  for (const section of visible) {
    const texts: { path: string; text: string }[] = [];
    strings(section.data, '', texts);
    const hit = nameAt ? texts.find((t) => nameAt.test(t.text)) : undefined;
    if (hit) {
      add(
        section,
        'source-name',
        'fix',
        `The text names the site this page was modelled on (in ${hit.path}).`,
        "Rewrite it for our company: never another company's name, clients, figures or quotes."
      );
    }
    const placeholder = texts.find((t) => PLACEHOLDER.test(t.text));
    if (placeholder) {
      add(
        section,
        'placeholder',
        'fix',
        `Placeholder text in ${placeholder.path}.`,
        'Write the real text.'
      );
    }
  }

  return findings;
}

/** A visible section back in its stored shape (for the heading outline). */
const toStored = (s: Visible) => ({ id: s.id, type: s.type, hidden: false, data: s.data });

type Add = (
  section: Visible | null,
  rule: FindingRule,
  severity: FindingSeverity,
  message: string,
  suggestion: string
) => void;

function checkSection(section: Visible, before: Visible | undefined, add: Add) {
  const { type, data } = section;
  const guide = BLOCK_GUIDE[type as keyof typeof BLOCK_GUIDE];
  if (!guide) return;
  const layout = Object.hasOwn(BLOCK_LAYOUTS, type) ? layoutOf(type as LayoutBlock, data) : null;
  const design = sectionDesign(data);

  // ── Block choice ──
  if (type === 'cards' && Array.isArray(data.items)) {
    const items = data.items as unknown[];
    const half = Math.max(1, Math.ceil(items.length / 2));
    if (items.filter((item) => hasLink(item, '/case-studies/')).length >= half) {
      add(
        section,
        'block-choice',
        'fix',
        'Case studies typed into cards.',
        'Use a case_studies section with our case studies (caseStudyIds); its cards link and update themselves.'
      );
    } else if (items.filter((item) => hasLink(item, '/blog/')).length >= half) {
      add(
        section,
        'block-choice',
        'fix',
        'Articles typed into cards.',
        'Use a collection_grid section with collection posts (layout carousel, limit 3, 6 or 9).'
      );
    }
  }
  if (type === 'cta_banner') {
    const cta = data.cta;
    if (LOGO_TOPIC.test(str(data.heading))) {
      add(
        section,
        'block-choice',
        'fix',
        'A call-to-action banner used for awards, certifications or partners.',
        'Use a logo_wall (layout captioned) with the ones we hold, or leave the section out.'
      );
    } else if (!isObject(cta) || !str(cta.label) || !str(cta.href)) {
      add(
        section,
        'block-choice',
        'fix',
        'A call-to-action banner with no button.',
        'Give it a cta, or use the block the content is for: logo_wall for logos and awards, rich_text for a statement.'
      );
    }
  }

  // ── Budgets ──
  const { items, text, refs } = guide.budget ?? {};
  if (items && Array.isArray(data[items.field])) {
    const list = (data[items.field] as unknown[]).filter(isObject);
    if (!within(list.length, items.count)) {
      add(
        section,
        'budget',
        'consider',
        `${list.length} ${items.field} (reads best at ${range(items.count)}).`,
        list.length > items.count[1]
          ? 'Split the section in two or cut the weakest items.'
          : 'Add items or use another block.'
      );
    }
    if (items.textFields && items.words) {
      const counts = list.map((item) =>
        items.textFields!.reduce((sum, f) => sum + wordsOf(item[f]), 0)
      );
      const over = counts.filter((n) => n > items.words![1]).length;
      if (over) {
        add(
          section,
          'budget',
          over * 2 >= counts.length ? 'fix' : 'consider',
          `${over} of ${counts.length} ${items.field} are over ${items.words[1]} words.`,
          `Keep each to ${range(items.words)} words; move detail into another section.`
        );
      }
      const shortest = Math.min(...counts);
      const longest = Math.max(...counts);
      if (counts.length >= 2 && longest > shortest * 2 && longest - shortest >= UNEVEN_MIN_GAP) {
        add(
          section,
          'uneven',
          'fix',
          `Its ${items.field} run from ${shortest} to ${longest} words, so they end at different heights.`,
          'Keep sibling items within 2× of each other: trim the long ones or fill out the short ones.'
        );
      }
    }
    if (items.fill && layout && items.fillLayouts?.includes(layout)) {
      const columns = typeof data.columns === 'number' ? data.columns : 3;
      const full = items.fill === 'columns' ? list.length % columns === 0 : FOURS.has(list.length);
      if (!full) {
        add(
          section,
          'row-fill',
          'fix',
          items.fill === 'columns'
            ? `${list.length} items in ${columns} columns leaves the last row part-empty.`
            : `${list.length} items leave the last row of four part-empty.`,
          items.fill === 'columns'
            ? `Use a multiple of ${columns} items, change columns, or use the carousel layout.`
            : 'Use 3, 4, 6 or 8, or the rows layout.'
        );
      }
    }
  }
  for (const t of text ?? []) {
    const n = wordsOf(data[t.field]);
    if (n > t.words[1]) {
      add(
        section,
        'budget',
        n > t.words[1] * 1.5 ? 'fix' : 'consider',
        `${t.field} has ${n} words (budget ${range(t.words)}).`,
        type === 'text_media' || type === 'rich_text'
          ? 'Cut it, or split it into two sections.'
          : `Cut it to ${t.words[1]} words or fewer.`
      );
    }
  }
  if (refs && Array.isArray(data[refs.field])) {
    const n = (data[refs.field] as unknown[]).length;
    if (!within(n, refs.count)) {
      add(
        section,
        'budget',
        n === 0 ? 'fix' : 'consider',
        n === 0
          ? `No ${refs.field}: the section renders empty.`
          : `${n} ${refs.field} (reads best at ${range(refs.count)}).`,
        n === 0
          ? 'Pick entries from the collection, or remove the section.'
          : 'Pick more or fewer entries.'
      );
    }
  }

  // ── Balance between the two sides ──
  if (HEAD_BLOCKS.has(type) && design.head !== 'stacked' && wordsOf(data.intro) > HEAD_INTRO_MAX) {
    add(
      section,
      'empty-side',
      'fix',
      `The intro beside the heading has ${wordsOf(data.intro)} words; the heading side is left empty under it.`,
      `Cut the intro to ${HEAD_INTRO_MAX} words or set design.head stacked.`
    );
  }
  if (type === 'accordion' && layout === 'split' && !data.image && !str(plain(data.intro))) {
    add(
      section,
      'empty-side',
      'fix',
      'Accordion beside its heading with no photo and no intro: a lone heading next to a long list.',
      'Add a photo or an intro on the left, or set design.layout stacked.'
    );
  }
  if (type === 'collection_grid' && layout === 'cards' && data.collection !== 'posts') {
    add(
      section,
      'block-choice',
      'consider',
      'Cards are made for articles; this collection shows as the list instead.',
      'Set collection posts, or choose design.layout list or carousel.'
    );
  }
  if (
    type === 'collection_grid' &&
    layout === 'gallery' &&
    data.collection !== 'industries' &&
    data.collection !== 'services'
  ) {
    add(
      section,
      'block-choice',
      'consider',
      'The gallery is made for industries and services; this collection shows as the list instead.',
      'Set collection industries or services, or choose design.layout list or carousel.'
    );
  }
  if (type === 'engagement' && Array.isArray(data.models)) {
    const models = data.models as Record<string, unknown>[];
    if (models.length >= 3 && !models.some((m) => m?.recommended === true)) {
      add(
        section,
        'block-choice',
        'consider',
        `${models.length} ways of working and none recommended: the reader has nothing to start from.`,
        'Set recommended on the one most clients choose.'
      );
    }
  }
  if (type === 'tech_stack' && Array.isArray(data.groups)) {
    const sizes = (data.groups as Record<string, unknown>[]).map((g) =>
      Array.isArray(g?.tools) ? g.tools.length : 0
    );
    const most = Math.max(...sizes);
    const least = Math.min(...sizes);
    if (sizes.length > 1 && least > 0 && most > least * 2) {
      add(
        section,
        'uneven',
        'consider',
        `The tech stack groups hold ${least} to ${most} tools: the panel jumps in height between tabs.`,
        'Even them out (6–12 tools each), or merge the smallest group into another.'
      );
    }
  }
  if (type === 'offices' && Array.isArray(data.offices)) {
    const offices = data.offices as Record<string, unknown>[];
    const unpinned = offices.filter(
      (o) => typeof o?.lat !== 'number' || typeof o?.lng !== 'number'
    );
    if (unpinned.length) {
      add(
        section,
        'missing',
        'consider',
        `${unpinned.length} of ${offices.length} offices have no position, so no pin on the map.`,
        'Add a latitude and longitude to each office.'
      );
    }
    if (offices.filter((o) => o?.kind === 'hq').length > 1) {
      add(
        section,
        'block-choice',
        'consider',
        'More than one office is marked as the headquarters.',
        'Keep one headquarters; mark the others as an office or a delivery centre.'
      );
    }
  }
  if (type === 'tabs' && layout === 'stack' && Array.isArray(data.items)) {
    const items = data.items as Record<string, unknown>[];
    const bare = items.filter((item) => !item?.image).length;
    if (bare) {
      add(
        section,
        'empty-side',
        'fix',
        `${bare} of ${items.length} stacked cards have no photo; their right side is empty.`,
        'Give every item an image, or set design.layout vertical.'
      );
    }
    if (items.length > 6) {
      add(
        section,
        'budget',
        'consider',
        `${items.length} stacked cards: a long scroll before the next section.`,
        'Keep 3–6 cards, or set design.layout vertical.'
      );
    }
  }
  if (type === 'case_studies' && layout === 'showcase') {
    const ids = Array.isArray(data.caseStudyIds) ? data.caseStudyIds.length : 0;
    const count = ids || (typeof data.limit === 'number' ? data.limit : 0);
    if (count && (count < 3 || count > 5)) {
      add(
        section,
        'budget',
        'consider',
        `The showcase is made for 3–5 case studies; this one ${ids ? 'picks' : 'shows up to'} ${count}.`,
        ids
          ? 'Pick 3–5 caseStudyIds, or set design.layout carousel.'
          : 'Set limit 3–5, or set design.layout carousel.'
      );
    }
  }
  if (
    type === 'stats' &&
    layout === 'split' &&
    (!str(data.heading) || (Array.isArray(data.statIds) && data.statIds.length !== 4))
  ) {
    add(
      section,
      'empty-side',
      'fix',
      'Figures beside the heading need a heading on the left and 4 figures on the right.',
      'Add a heading and pick 4 stats, or set design.layout grid.'
    );
  }
  if (type === 'cta_banner' && layout === 'media' && !data.image) {
    add(
      section,
      'empty-side',
      'fix',
      'A media banner with no image.',
      'Add an image or set design.layout band.'
    );
  }
  if (type === 'text_media' && layout === 'bleed' && !data.image) {
    add(
      section,
      'empty-side',
      'fix',
      'An edge-to-edge image layout with no image.',
      'Add an image or set design.layout inset.'
    );
  }
  if (
    type === 'text_media' &&
    before?.type === 'text_media' &&
    data.image &&
    before.data.image &&
    str(data.imageSide) === str(before.data.imageSide)
  ) {
    add(
      section,
      'empty-side',
      'consider',
      'Two text_media sections in a row with their photos on the same side.',
      'Alternate imageSide.'
    );
  }
  if (type === 'tabs' && Array.isArray(data.items)) {
    const tabs = (data.items as unknown[]).filter(isObject);
    const withImage = tabs.filter((tab) => tab.image).length;
    if (withImage && withImage < tabs.length) {
      add(
        section,
        'uneven',
        'fix',
        `${withImage} of ${tabs.length} tabs have a photo, so the panel jumps in height between tabs.`,
        'Give every tab a photo, or none.'
      );
    }
  }

  // ── Headings and what the block needs ──
  if (type !== 'hero' && str(data.headingSize) === 'display') {
    add(
      section,
      'headings',
      'consider',
      'A display-size heading outside the hero.',
      'Use large (the default) for section headings.'
    );
  }
  if (type === 'hero' && layout === 'panels') {
    const slides = Array.isArray(data.slides) ? (data.slides as Record<string, unknown>[]) : [];
    if (slides.length < 2) {
      add(
        section,
        'missing',
        'fix',
        `Photo panels with ${slides.length} more panel${slides.length === 1 ? '' : 's'}; they need 2–4.`,
        'Add slides, or set design.layout standard.'
      );
    }
    if (!str(data.eyebrow)) {
      add(
        section,
        'missing',
        'consider',
        'The first photo panel has no eyebrow to label it when closed.',
        'Add an eyebrow of 1–3 words.'
      );
    }
    const lengths = [str(data.headline), ...slides.map((slide) => str(slide?.headline))].map(
      (headline) => headline.length
    );
    if (slides.length && Math.max(...lengths) > 2 * Math.min(...lengths)) {
      add(
        section,
        'uneven',
        'consider',
        'The panel headlines differ in length by more than 2×; the open panel changes height as they take turns.',
        'Bring the headlines within 2× of each other.'
      );
    }
  }
  if (type === 'hero' && !data.image) {
    add(
      section,
      'missing',
      'consider',
      'The hero has no image.',
      'Add an image that fits the topic.'
    );
  }
}
