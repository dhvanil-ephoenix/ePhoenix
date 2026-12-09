import { BLOCK_TYPES, isBlockType, type BlockType } from '../blocks';
import { BLOCK_LAYOUTS, type LayoutBlock } from '../design';
import { BLOCK_GUIDE, type BlockGuide, type Range } from './blocks';
import { CONTENT_PATTERNS, PAGE_RULES, type PageRuleTopic } from './page';

/*
 * The guide as text for an agent (the MCP's get_guide): one topic at a time, in compact markdown,
 * so each answer stays small.
 */

export const GUIDE_TOPICS = [
  'overview',
  'patterns',
  'blocks',
  ...(Object.keys(PAGE_RULES) as PageRuleTopic[])
] as const;
export type GuideTopic = (typeof GUIDE_TOPICS)[number];

const isRuleTopic = (topic: string): topic is PageRuleTopic => Object.hasOwn(PAGE_RULES, topic);

const range = ([min, max]: Range) => (min === max ? `${min}` : `${min}–${max}`);

function rules(topic: PageRuleTopic): string {
  const group = PAGE_RULES[topic];
  return [
    `## ${group.title}`,
    ...group.rules.map((rule) => (/^\d+\./.test(rule) ? rule : `- ${rule}`))
  ].join('\n');
}

function patterns(): string {
  return [
    '## Content patterns → blocks',
    '| Content | Block | Layout | Note |',
    '|---|---|---|---|',
    ...CONTENT_PATTERNS.map(
      (p) =>
        `| ${p.content} | ${p.block === 'nothing' ? 'leave it out' : p.block} | ${p.layout ?? ''} | ${p.note ?? ''} |`
    )
  ].join('\n');
}

function budgetLines(guide: BlockGuide): string[] {
  const out: string[] = [];
  const { items, text, refs } = guide.budget ?? {};
  if (items) {
    let line = `- ${items.field}: ${range(items.count)} items`;
    if (items.words) line += `, ${range(items.words)} words each`;
    const where = items.fillLayouts?.length ? ` in ${items.fillLayouts.join(' and ')}` : '';
    if (items.fill === 'columns') line += `, a multiple of columns${where}`;
    if (items.fill === 'fours') line += `, 3, 4, 6 or 8${where} so rows are full`;
    out.push(line);
  }
  for (const t of text ?? []) out.push(`- ${t.field}: ${range(t.words)} words`);
  if (refs) out.push(`- ${refs.field}: ${range(refs.count)} entries`);
  return out;
}

/** One block's guide as markdown. */
export function blockGuideText(type: BlockType): string {
  const guide = BLOCK_GUIDE[type];
  const lines = [`### ${type}`, guide.useFor];
  if (guide.perPage) lines.push(`At most ${guide.perPage} per page.`);
  if (guide.notFor.length) {
    lines.push(
      'Not for: ' +
        guide.notFor
          .map((n) => `${n.content} → ${n.use === 'nothing' ? 'leave it out' : n.use}`)
          .join('; ')
    );
  }
  if (guide.layouts) {
    const order: readonly string[] =
      BLOCK_LAYOUTS[type as LayoutBlock] ?? Object.keys(guide.layouts);
    lines.push(
      'Layouts (design.layout; null = the first):',
      ...order.map((name) => `- ${name}: ${guide.layouts?.[name] ?? ''}`)
    );
  }
  const budget = budgetLines(guide);
  if (budget.length) lines.push('Budget:', ...budget);
  lines.push('Balance:', ...guide.balance.map((b) => `- ${b}`));
  if (guide.needs?.length) lines.push(`Needs: ${guide.needs.join('; ')}.`);
  return lines.join('\n');
}

function overview(): string {
  return [
    '# How to build a page',
    'Read this before you build or restructure a page. Topics: ' +
      GUIDE_TOPICS.join(', ') +
      ', or a block type for its full guide.',
    '',
    'Work in this order: plan the sections with the content patterns table, write the copy inside each block’s budget, design (layouts, tones, jump-nav labels), then run check_page and fix everything marked fix before you show the preview_link.',
    '',
    '## Blocks',
    ...BLOCK_TYPES.map((type) => `- ${type}: ${BLOCK_GUIDE[type].useFor}`),
    '',
    ...(Object.keys(PAGE_RULES) as PageRuleTopic[]).flatMap((topic) => [rules(topic), ''])
  ].join('\n');
}

/** The guide for a topic (see GUIDE_TOPICS) or a block type; null for anything else. */
export function guideText(topic: string): string | null {
  if (topic === 'overview') return overview();
  if (topic === 'patterns') return patterns();
  if (topic === 'blocks') return BLOCK_TYPES.map(blockGuideText).join('\n\n');
  if (isRuleTopic(topic)) return rules(topic);
  if (isBlockType(topic)) return blockGuideText(topic);
  return null;
}
