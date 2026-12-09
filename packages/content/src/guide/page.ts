import type { BlockType } from '../blocks';

/*
 * The page rules: how sections fit together into a page. Agents read them through get_guide; the
 * ones that can be measured are checked by checkPage (./check.ts).
 *
 * Never name another company, site or brand here: describe content patterns, not where they were
 * seen.
 */

/** A kind of content found on a page, and the block (and layout) it belongs in. */
export interface ContentPattern {
  content: string;
  block: BlockType | 'nothing';
  layout?: string;
  note?: string;
}

/** Content patterns → blocks: read it whenever you plan a page or rebuild one from a reference. */
export const CONTENT_PATTERNS: readonly ContentPattern[] = [
  {
    content: 'Page opening: what this page is about, a line under it, a button',
    block: 'hero',
    note: 'Always first; its headline is the h1.'
  },
  {
    content: 'A home page opening with several strands to show (what we do, our work, who we are)',
    block: 'hero',
    layout: 'panels',
    note: 'The hero is the first panel; add 2–4 slides, each with a photo and a button.'
  },
  {
    content: 'Links to the sections further down a long page',
    block: 'jump_nav',
    note: 'Right after the hero; label 4–7 sections with design.navLabel.'
  },
  {
    content: 'An intro or positioning paragraph (up to about 140 words) with a heading',
    block: 'text_media',
    note: 'Add a photo when there is one.'
  },
  {
    content: 'What is included / what we offer: 3–9 offerings, each a title and 1–2 sentences',
    block: 'cards',
    layout: 'grid',
    note: 'variant capability or feature; items a multiple of columns.'
  },
  {
    content: 'Numbered benefits, outcomes or steps (3–4)',
    block: 'process',
    layout: 'columns'
  },
  {
    content: 'Old way → new way, problem → answer',
    block: 'cards',
    note: 'Give every card a `before`.'
  },
  {
    content: 'The scope of a service: 3–8 topics with a paragraph each',
    block: 'accordion',
    layout: 'split',
    note: 'With a photo or intro on the left; otherwise stacked.'
  },
  {
    content: 'Domains, segments or sub-services that each need a paragraph and a photo',
    block: 'tabs',
    layout: 'vertical'
  },
  {
    content: 'The main services on a home page, each with a photo, a short text and a button',
    block: 'tabs',
    layout: 'stack',
    note: '3–6 items, every one with a photo.'
  },
  {
    content: 'The industries we serve',
    block: 'collection_grid',
    layout: 'gallery',
    note: 'collection industries; give each industry an icon and a photo on its page.'
  },
  {
    content: 'Key figures',
    block: 'stats',
    note: 'Only figures we can back up; 3 or 4. With a heading and 4 figures: layout split on tone dark.'
  },
  {
    content: 'Customer quotes',
    block: 'testimonials',
    note: 'All of them in one section.'
  },
  {
    content: 'Case studies / success stories',
    block: 'case_studies',
    layout: 'strips',
    note: 'Pick ours by id; never type case studies into cards. With covers and videos, the showcase layout puts 3–5 of them in a row.'
  },
  {
    content: 'Articles, insights, blog posts',
    block: 'collection_grid',
    layout: 'carousel',
    note: 'collection posts; set limit 3, 6 or 9. Or layout cards with limit 4 (two by two).'
  },
  {
    content: 'Logos: clients, partners, certifications, awards',
    block: 'logo_wall',
    layout: 'captioned',
    note: 'Only ones we hold; never a banner with a heading over nothing.'
  },
  {
    content: 'A short prompt with a button between sections',
    block: 'cta_banner',
    layout: 'band',
    note: 'Or media with a photo, or aside beside a short section.'
  },
  {
    content: 'Questions and answers',
    block: 'faq',
    note: 'From the FAQ collection; 4–10.'
  },
  {
    content: 'A contact form',
    block: 'lead_form',
    note: 'Last or next to last; once.'
  },
  {
    content: 'Options compared side by side',
    block: 'comparison'
  },
  {
    content: 'How clients can work with us (engagement or pricing models)',
    block: 'engagement',
    note: 'Once, on a service or how-we-work page; recommend one.'
  },
  {
    content: 'The technologies and tools we use, in groups',
    block: 'tech_stack',
    note: 'On service and industry pages; once.'
  },
  {
    content: 'Our offices and where they are',
    block: 'offices',
    note: 'On the about or contact page; once.'
  },
  {
    content: 'One strong claim or figure to pause on',
    block: 'statement',
    note: 'At most once a page, between dense sections.'
  },
  {
    content:
      'Content we have nothing true to put in (awards we do not hold, clients we do not have)',
    block: 'nothing',
    note: 'Leave it out; do not invent it.'
  }
];

export interface RuleGroup {
  title: string;
  rules: readonly string[];
}

export const PAGE_RULES = {
  rhythm: {
    title: 'Rhythm: how sections follow each other',
    rules: [
      'Start with the hero and end with a closing call to action: a lead_form, or a cta_banner (poster or band).',
      'A page reads best at 7–12 sections. Merge or drop sections that repeat a point.',
      'Never put two sections of the same block type next to each other (two text_media in a row are the one exception: they join into one ruled block).',
      'Sections with no tone alternate white and tint by themselves, so leave design.tone null by default. Set tone on purpose: one dark section every 4–6 sections (a key message, a cta_banner band, the stats) gives the page a beat; a page with none reads flat.',
      'The case_studies strips sit on their own blue sheet: they also break the alternation, so count them as a feature band.',
      'Do not set the same explicit tone on two neighbours; they merge into one block.',
      'Vary the layouts: not every cards section a grid, not every list a carousel. Use the layout that fits the content (get_guide topic blocks).',
      'Use spacing compact for a slim band or a small follow-up, roomy for a single statement; leave it null elsewhere.'
    ]
  },
  choosing: {
    title: 'Choosing a block',
    rules: [
      'Go through the content patterns table first; use a collection-backed block (case_studies, collection_grid, testimonials, faq, stats, logo_wall, team) whenever the content is in a collection.',
      'Never use cards for case studies, articles or logos, and never a cta_banner without a button.',
      'At most one per page: hero, jump_nav, testimonials, faq, case_studies, lead_form, statement, engagement, tech_stack, offices.',
      'Use custom only when no block fits.'
    ]
  },
  balance: {
    title: 'Balance: both sides of a section end together',
    rules: [
      'Most sections are two columns (heading and intro on one side, content on the other). Fill both: a lone heading beside a long list, or a long paragraph beside nothing, looks broken.',
      'Keep sibling items within 2× of each other in length (cards, steps, tabs, accordion items).',
      'Fill the rows: in grids use a multiple of the columns; in four-to-a-row layouts use 3, 4, 6 or 8.',
      'Keep each block inside its word budget (get_guide topic blocks, or describe_block → guide.budget). Over budget: split the content into two sections or cut it.',
      'A section head with a long intro (over 45 words) needs head: stacked.',
      'Give every tab a photo or none; give accordion split a photo or an intro.',
      'In consecutive text_media sections alternate imageSide.'
    ]
  },
  headings: {
    title: 'Headings',
    rules: [
      "One h1 per page: the hero's headline (headingTag h1, headingSize display).",
      'Section headings are h2 (leave headingTag null), item titles h3 (leave itemTag null). Do not skip a level.',
      'headingSize display only in the hero; large for section headings (the default); medium for a small follow-up section.',
      'Headings 3–10 words, written as a statement of value, not a label ("What you get", not "Overview").'
    ]
  },
  writing: {
    title: 'Writing',
    rules: [
      "Write for our company, in our voice: plain, specific, confident, second person to the reader ('you').",
      "When a page is modelled on another site, keep its topics and structure but write every line new. Never use another company's name, product names, clients, figures, awards, quotes or people.",
      'Only state facts, figures, clients and awards that are ours and true. If we have nothing true to say for a section, leave the section out.',
      'Button labels say what happens: "Book a consultation", "See the case study", not "Click here" or "Learn more" on every button.',
      'Keep inside the word budgets; cut adjectives before facts.'
    ]
  },
  reference: {
    title: 'Rebuilding a page from a reference',
    rules: [
      '1. Outline the reference: list each part with its purpose and how much content it has.',
      '2. Map each part to a block with the content patterns table. Merge parts that repeat (two testimonial areas → one testimonials section).',
      '3. Drop parts we have no true content for (awards, clients, figures) and parts that are site furniture (offices, menus, footers).',
      '4. Trim to 7–12 sections, hero first, a closing call to action last.',
      '5. Write new copy for our company (see Writing), inside each block’s word budget.',
      '6. Design: pick layouts, set one dark section every 4–6, label 4–7 sections for the jump_nav.',
      '7. Run check_page (pass the reference as source_url) and fix everything marked fix.',
      '8. Show the preview_link; publish only when asked.'
    ]
  }
} as const satisfies Record<string, RuleGroup>;

export type PageRuleTopic = keyof typeof PAGE_RULES;
