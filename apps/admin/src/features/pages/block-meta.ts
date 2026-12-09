import {
  blockRegistry,
  ELEMENTS,
  LAYOUT_LABELS,
  sectionDesign,
  type BlockType,
  type ElementType
} from '@ephoenix/content';
import type { TileColor } from '@/components/app/icon-tile';
import { Icons, type Icon } from '@/components/icons';

/** How the component picker shows a block or element: its tile and one line on what it is for. */
export interface ComponentMeta {
  icon: Icon;
  color: TileColor;
  description: string;
}

export type BlockCategory =
  | 'Openers'
  | 'Text'
  | 'Lists and grids'
  | 'Proof'
  | 'Live content'
  | 'Navigation'
  | 'Advanced';

/** The picker's groups, in order. */
export const BLOCK_CATEGORIES: readonly BlockCategory[] = [
  'Openers',
  'Text',
  'Lists and grids',
  'Proof',
  'Live content',
  'Navigation',
  'Advanced'
];

export const BLOCK_META: Record<BlockType, ComponentMeta & { category: BlockCategory }> = {
  hero: {
    icon: Icons.blockHero,
    color: 'blue',
    category: 'Openers',
    description: 'The page opener: headline, subline, buttons and an image.'
  },
  cta_banner: {
    icon: Icons.blockCta,
    color: 'orange',
    category: 'Openers',
    description: 'A bold band that asks the visitor to get in touch.'
  },
  rich_text: {
    icon: Icons.blockRichText,
    color: 'zinc',
    category: 'Text',
    description: 'Free text: paragraphs, lists, links and tables.'
  },
  text_media: {
    icon: Icons.blockTextMedia,
    color: 'cyan',
    category: 'Text',
    description: 'Text beside an image, on either side.'
  },
  quote: {
    icon: Icons.blockQuote,
    color: 'fuchsia',
    category: 'Text',
    description: 'One large quotation with its source.'
  },
  highlights: {
    icon: Icons.blockHighlights,
    color: 'teal',
    category: 'Text',
    description: 'Ruled rows of short points under a heading.'
  },
  cards: {
    icon: Icons.blockCards,
    color: 'indigo',
    category: 'Lists and grids',
    description: 'A grid of cards with a title, text and an optional link.'
  },
  process: {
    icon: Icons.blockProcess,
    color: 'emerald',
    category: 'Lists and grids',
    description: 'Numbered steps that explain how you work.'
  },
  stats: {
    icon: Icons.blockStats,
    color: 'amber',
    category: 'Lists and grids',
    description: 'Key numbers from the Stats collection.'
  },
  faq: {
    icon: Icons.blockFaq,
    color: 'sky',
    category: 'Lists and grids',
    description: 'Questions and answers from the FAQ collection.'
  },
  logo_wall: {
    icon: Icons.blockLogos,
    color: 'stone',
    category: 'Proof',
    description: 'Client logos from the Clients collection.'
  },
  testimonials: {
    icon: Icons.blockTestimonials,
    color: 'green',
    category: 'Proof',
    description: 'What clients say, from the Testimonials collection.'
  },
  case_studies: {
    icon: Icons.blockCaseStudies,
    color: 'rose',
    category: 'Proof',
    description: 'Recent case studies, newest first.'
  },
  team: {
    icon: Icons.blockTeam,
    color: 'pink',
    category: 'Proof',
    description: 'People from the Team collection.'
  },
  collection_grid: {
    icon: Icons.blockCollection,
    color: 'violet',
    category: 'Live content',
    description: 'A list of posts, services or another collection, kept up to date.'
  },
  lead_form: {
    icon: Icons.blockLeadForm,
    color: 'red',
    category: 'Live content',
    description: 'The contact form; replies arrive under Leads.'
  },
  tabs: {
    icon: Icons.blockTabs,
    color: 'blue',
    category: 'Lists and grids',
    description: 'Tabs that each open a panel of text and an image, one at a time.'
  },
  accordion: {
    icon: Icons.blockAccordion,
    color: 'green',
    category: 'Lists and grids',
    description: 'Titles that open to show their text, beside an optional image.'
  },
  comparison: {
    icon: Icons.blockComparison,
    color: 'rose',
    category: 'Lists and grids',
    description: 'A table that compares two or three options row by row.'
  },
  statement: {
    icon: Icons.blockStatement,
    color: 'blue',
    category: 'Text',
    description: 'One strong sentence or figure, set very large, with words picked out in colour.'
  },
  engagement: {
    icon: Icons.blockEngagement,
    color: 'teal',
    category: 'Lists and grids',
    description:
      'The ways a client can work with you, as cards side by side; one can be recommended.'
  },
  tech_stack: {
    icon: Icons.blockTechStack,
    color: 'indigo',
    category: 'Lists and grids',
    description: 'The technologies you use, in groups: each group a tab, its tools as chips.'
  },
  offices: {
    icon: Icons.blockOffices,
    color: 'sky',
    category: 'Proof',
    description: 'Your offices on a dotted world map, with a card for each: address, phone, email.'
  },
  jump_nav: {
    icon: Icons.blockJumpNav,
    color: 'yellow',
    category: 'Navigation',
    description: 'A sticky list of links to the sections below that have a jump-nav label.'
  },
  custom: {
    icon: Icons.blockCustom,
    color: 'purple',
    category: 'Advanced',
    description: 'Your own layout: rows and columns of headings, text, images and more.'
  },
  shared_section: {
    icon: Icons.blockShared,
    color: 'emerald',
    category: 'Advanced',
    description: 'A section template shown here and kept in sync with it.'
  }
};

export const ELEMENT_META: Record<ElementType, ComponentMeta> = {
  heading: { icon: Icons.elementHeading, color: 'blue', description: ELEMENTS.heading.hint },
  eyebrow: { icon: Icons.elementEyebrow, color: 'sky', description: ELEMENTS.eyebrow.hint },
  text: { icon: Icons.blockRichText, color: 'zinc', description: ELEMENTS.text.hint },
  image: { icon: Icons.elementImage, color: 'cyan', description: ELEMENTS.image.hint },
  button: { icon: Icons.elementButton, color: 'orange', description: ELEMENTS.button.hint },
  list: { icon: Icons.elementList, color: 'emerald', description: ELEMENTS.list.hint },
  stat: { icon: Icons.blockStats, color: 'amber', description: ELEMENTS.stat.hint },
  quote: { icon: Icons.blockQuote, color: 'fuchsia', description: ELEMENTS.quote.hint },
  video: { icon: Icons.elementVideo, color: 'red', description: ELEMENTS.video.hint },
  embed: { icon: Icons.elementEmbed, color: 'stone', description: ELEMENTS.embed.hint },
  arrow: { icon: Icons.elementArrow, color: 'indigo', description: ELEMENTS.arrow.hint },
  divider: { icon: Icons.elementDivider, color: 'zinc', description: ELEMENTS.divider.hint },
  spacer: { icon: Icons.elementSpacer, color: 'zinc', description: ELEMENTS.spacer.hint },
  cards: { icon: Icons.blockCards, color: 'violet', description: ELEMENTS.cards.hint }
};

/** Field names that best describe a section, in order of preference. */
const SUMMARY_KEYS = ['headline', 'heading', 'title', 'quote', 'eyebrow', 'label', 'intro'];

/**
 * A short line that tells sections of the same type apart in the list ("Pull quote — Ship
 * small…"): the first of its headline-like fields that has text.
 */
export function sectionSummary(type: BlockType, data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  const names = blockRegistry[type].fields
    .filter((field) => field.type === 'text' || field.type === 'textarea')
    .map((field) => field.name);
  const ordered = [
    ...SUMMARY_KEYS.filter((key) => names.includes(key)),
    ...names.filter((name) => !SUMMARY_KEYS.includes(name))
  ];
  for (const name of ordered) {
    const value = row[name];
    if (typeof value === 'string' && value.trim()) return value.trim().replace(/\s+/g, ' ');
  }
  return null;
}

const TONE_CHIPS: Record<string, string> = { light: 'Light', tint: 'Tint', dark: 'Dark' };
const SPACING_CHIPS: Record<string, string> = {
  compact: 'Compact',
  normal: 'Normal spacing',
  roomy: 'Roomy'
};

/**
 * A section's design choices as short chips for its card ("Dark", "Compact", "Carousel",
 * "# Industries"), so the list shows at a glance which sections were changed from as designed.
 */
export function designChips(type: BlockType, data: unknown): string[] {
  const d = sectionDesign(data);
  const chips: string[] = [];
  if (d.tone) chips.push(TONE_CHIPS[d.tone] ?? d.tone);
  if (d.spacing) chips.push(SPACING_CHIPS[d.spacing] ?? d.spacing);
  if (d.head === 'stacked') chips.push('Heading above');
  if (d.layout && type !== 'custom') chips.push(LAYOUT_LABELS[d.layout] ?? d.layout);
  if (d.navLabel) chips.push(`# ${d.navLabel}`);
  return chips;
}
