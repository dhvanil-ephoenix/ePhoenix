import type { BlockType } from '../blocks';

/*
 * The block guide: for each section block, what content it is for, what it is not for (and which
 * block to use instead), when each of its layouts fits, how much content fills it, and what keeps
 * its two sides in balance. Agents read it through the MCP (get_guide, describe_block) and
 * checkPage (./check.ts) enforces the budgets.
 *
 * The figures come from how the website lays each block out (apps/web's section components and
 * stylesheets): which column holds what and how wide it is, so that both sides of a section end
 * at about the same height on a 1440px screen.
 *
 * Never name another company, site or brand here: describe content patterns, not where they were
 * seen.
 */

/** A [min, max] range, both inclusive. */
export type Range = readonly [number, number];

/** How the items of a block fill its layout. */
export type ItemFill =
  /** A whole number of rows: a multiple of the block's `columns` (3 when unset). */
  | 'columns'
  /** At most four to a row: 2, 3, 4, 6 or 8. */
  | 'fours';

export interface ItemBudget {
  /** The array in the block's data that holds the items. */
  field: string;
  /** How many items read well (the schema may allow more). */
  count: Range;
  /** The item fields whose words count (plain text or rich text). */
  textFields?: readonly string[];
  /** Words per item, over its text fields. */
  words?: Range;
  /** How the items should fill the rows… */
  fill?: ItemFill;
  /** …in these layouts (the others scroll or stack, so any count fits). */
  fillLayouts?: readonly string[];
}

export interface TextBudget {
  /** A field in the block's data (plain text or rich text). */
  field: string;
  words: Range;
}

export interface RefBudget {
  /** The array of collection ids (testimonialIds, faqIds…). */
  field: string;
  count: Range;
}

export interface BlockBudget {
  items?: ItemBudget;
  text?: readonly TextBudget[];
  refs?: RefBudget;
}

export interface BlockGuide {
  /** What content the block is for, in a line. */
  useFor: string;
  /** Content that looks like a fit but belongs in another block. */
  notFor: readonly { content: string; use: BlockType | 'nothing' }[];
  /** Each of the block's layouts (BLOCK_LAYOUTS, first is the default): when it fits. */
  layouts?: Readonly<Record<string, string>>;
  budget?: BlockBudget;
  /** What sits on each side and what keeps the two sides even. */
  balance: readonly string[];
  /** What it needs to look right (media, collection entries). */
  needs?: readonly string[];
  /** At most this many on a page. */
  perPage?: number;
}

/** The section head shared by most blocks: heading left, intro right (Design → head: split). */
const HEAD_BALANCE =
  'Section head: the heading sits on the left and the intro on the right. Keep the intro to 15–45 words so it ends level with a two- or three-line heading; with no intro the heading runs the full width, which is fine. A longer intro needs head: stacked.';

export const BLOCK_GUIDE: Record<BlockType, BlockGuide> = {
  hero: {
    useFor:
      "The page's first section: the h1 headline, one supporting line, one or two buttons and an image.",
    notFor: [{ content: 'a second headline further down the page', use: 'cta_banner' }],
    layouts: {
      standard: 'Headline, line and buttons beside or over the photo.',
      panels:
        'Photo panels for a home page: the hero is the first panel and `slides` adds 2–4 more (label, headline, text, photo, button). One panel is open at a time and they take turns; the others are narrow photo strips with their label read sideways.'
    },
    budget: {
      text: [
        { field: 'headline', words: [3, 10] },
        { field: 'subline', words: [12, 35] }
      ]
    },
    balance: [
      'Headline on the left, image on the right: a headline of more than 10 words wraps to four lines and pushes the buttons below the image. Put the detail in the subline.',
      'Set headingTag h1 and headingSize display; use the eyebrow for the page type (for example the industry or service).',
      'Photo panels: the eyebrow labels the first panel. Give every panel a photo and keep the headlines within 2× of each other in length, so the open panel does not jump in height as they take turns.'
    ],
    needs: ['an image (a photo or illustration that fits the topic)', 'a primary button'],
    perPage: 1
  },
  jump_nav: {
    useFor: 'A row of links to the labelled sections of a long page, right under the hero.',
    notFor: [{ content: 'a short page (fewer than 6 sections)', use: 'nothing' }],
    layouts: {
      rail: 'A rail at the side that follows the scroll: long pages with 5–7 labelled sections.',
      bar: 'A bar under the header: pages with 3–5 labelled sections.'
    },
    balance: [
      'It lists the sections that have design.navLabel. Label 4–7 sections, 1–3 words each, in page order; label the sections a reader would jump to, not every one.'
    ],
    perPage: 1
  },
  text_media: {
    useFor:
      'A short piece of copy with a heading: the page intro, a positioning statement, one idea explained, with an optional photo.',
    notFor: [
      { content: 'a list of offerings, benefits or features', use: 'cards' },
      { content: 'long copy over about 140 words (an article, a policy)', use: 'rich_text' }
    ],
    layouts: {
      inset: 'The photo as a small shard beside the text: most uses.',
      bleed: 'The photo runs to the edge of the sheet: when the photo carries the section.'
    },
    budget: { text: [{ field: 'body', words: [40, 140] }] },
    balance: [
      'Heading on the left (a third of the width), text on the right at a reading measure, the photo on its side. A body over 140 words leaves the left column empty for most of the section: split it into two text_media sections in a row (they join into one ruled block) or cut it.',
      'Keep the heading to 3–10 words. In consecutive text_media sections alternate imageSide.'
    ],
    needs: ['an image when the layout is bleed']
  },
  cards: {
    useFor:
      'A set of 3–12 parallel items, each a title and a short text: offerings, capabilities, problems, values, features.',
    notFor: [
      { content: 'case studies', use: 'case_studies' },
      { content: 'articles, insights or blog posts', use: 'collection_grid' },
      { content: 'logos of clients, partners or awards', use: 'logo_wall' },
      { content: 'numbered steps of a process', use: 'process' },
      { content: 'items that each need a paragraph and a photo', use: 'tabs' }
    ],
    layouts: {
      grid: 'Numbered cells in rows of `columns`: the default for 3–9 short items.',
      carousel:
        'A sideways carousel, `columns` in view: 5–12 items that would make the page too long.',
      expand:
        "Each card's text opens under its title: 4–8 items whose texts are long (40–60 words).",
      bento: 'The first cell large, the others on plates: 4–7 items where the first leads.'
    },
    budget: {
      items: {
        field: 'items',
        count: [3, 12],
        textFields: ['text'],
        words: [12, 45],
        fill: 'columns',
        fillLayouts: ['grid']
      }
    },
    balance: [
      HEAD_BALANCE,
      'In a grid every row should be full: use a multiple of `columns` (3 items in 3 columns, 4 in 2 or 4, 6 in 3). Keep the texts within 2× of each other so the cells end together.',
      'Use the right variant: problem for pain points, capability or feature for what we offer, value for principles, persona for audiences. Give every card a `before` only to show old way → new way.'
    ]
  },
  process: {
    useFor: 'Numbered steps or numbered benefits: how we work, what a client gets, in order.',
    notFor: [{ content: 'items with no order or number', use: 'cards' }],
    layouts: {
      rows: 'One ruled row per step: 3–6 steps with 20–60 words each.',
      columns: 'Steps side by side, up to four to a row: 3 or 4 short steps (15–35 words).'
    },
    budget: {
      items: {
        field: 'steps',
        count: [3, 6],
        textFields: ['text'],
        words: [15, 60],
        fill: 'fours',
        fillLayouts: ['columns']
      }
    },
    balance: [
      HEAD_BALANCE,
      'In columns use 3 or 4 steps (or 6 or 8) so no row is half empty, and keep the texts within 2× of each other.'
    ]
  },
  highlights: {
    useFor: 'Short ruled facts or points, a title and one sentence each.',
    notFor: [{ content: 'figures with labels', use: 'stats' }],
    layouts: {
      dial: 'Ruled rows: 3–6 points.',
      columns: 'Side by side: 3 or 4 points.'
    },
    budget: {
      items: {
        field: 'items',
        count: [3, 6],
        textFields: ['text'],
        words: [8, 35],
        fill: 'fours',
        fillLayouts: ['columns']
      }
    },
    balance: ['Keep the points within 2× of each other in length.']
  },
  stats: {
    useFor: 'Key figures with labels, from the stats collection.',
    notFor: [{ content: 'figures we cannot back up', use: 'nothing' }],
    layouts: {
      grid: 'A row of figures between rules: 3 or 4 figures, with or without a heading.',
      split:
        'The heading on the left, the figures two by two on the right: exactly 4 figures and a heading of 4–12 words. Strongest with design.tone dark, followed by a logo_wall (captioned) of awards on the same tone.'
    },
    budget: { refs: { field: 'statIds', count: [3, 4] } },
    balance: [
      'Up to four figures to a row: use 3 or 4. Without a heading the figures join the section above as its footer.',
      'split needs a heading on its left and 4 figures on its right; with 3 the grid has a hole.'
    ],
    needs: ['entries in the stats collection']
  },
  logo_wall: {
    useFor: 'Logos: clients, partners, certifications and awards we hold.',
    notFor: [
      { content: 'awards or certifications we do not hold', use: 'nothing' },
      { content: 'a banner with a heading and no button', use: 'rich_text' }
    ],
    layouts: {
      marquee: 'A moving band: the home page.',
      grid: 'A still grid: inner pages.',
      captioned:
        'A grid with names under the logos: awards and certifications, where the name says what it is.'
    },
    budget: { refs: { field: 'clientIds', count: [4, 24] } },
    balance: ['Use 4, 6, 8, 12 or more logos so the grid rows are full.'],
    needs: ['entries in the clients collection with logos']
  },
  testimonials: {
    useFor: 'Quotes from customers, from the testimonials collection: one section per page.',
    notFor: [{ content: 'a single short quote inside the copy', use: 'quote' }],
    layouts: {
      track: 'A sideways track of cards: 3–8 testimonials.',
      carousel:
        'One quote at a time in large type: 2–5 testimonials whose quotes are within 2× of each other.'
    },
    budget: { refs: { field: 'testimonialIds', count: [2, 8] } },
    balance: ['Put all the quotes for a page in this one section.'],
    needs: ['entries in the testimonials collection'],
    perPage: 1
  },
  quote: {
    useFor: 'One pull quote, up to 40 words, with an attribution.',
    notFor: [{ content: 'several customer quotes', use: 'testimonials' }],
    budget: { text: [{ field: 'quote', words: [8, 40] }] },
    balance: ['Quotes in a row join into one sheet; keep them to two.']
  },
  faq: {
    useFor: 'Questions and answers, from the FAQ collection.',
    notFor: [{ content: 'a list of services with details', use: 'accordion' }],
    budget: { refs: { field: 'faqIds', count: [4, 10] } },
    balance: [
      'The heading and intro sit on the left (two fifths), the questions on the right. With 4–10 questions both sides end close; give it an intro of 15–40 words.'
    ],
    needs: ['entries in the FAQ collection'],
    perPage: 1
  },
  team: {
    useFor: 'People, from the team collection.',
    notFor: [],
    budget: { refs: { field: 'memberIds', count: [3, 12] } },
    balance: ['Use 3, 4, 6, 8 or 12 people so the rows are full.'],
    needs: ['entries in the team collection with photos']
  },
  cta_banner: {
    useFor: 'A call to action: a short heading, a line of text and a button.',
    notFor: [
      { content: 'a heading over a row of logos or awards', use: 'logo_wall' },
      { content: 'a banner with no button', use: 'rich_text' }
    ],
    layouts: {
      poster:
        'The full consultation poster with its form: once, near the end of a page that has no lead_form.',
      band: 'One slim row: a short prompt between sections (heading up to 10 words, text up to 20).',
      media: 'A card with a photo beside the text: a mid-page prompt with a photo.',
      aside:
        'A tile beside the section before it: after a short section (cards, process, text_media).'
    },
    budget: {
      text: [
        { field: 'heading', words: [3, 12] },
        { field: 'text', words: [0, 30] }
      ]
    },
    balance: [
      'Every banner needs a button (cta) with a real label (not "Click here").',
      'media needs an image; without one use band.'
    ],
    needs: ['a cta']
  },
  rich_text: {
    useFor:
      'Long-form copy with its own headings and lists: legal pages, articles, a long explanation.',
    notFor: [{ content: 'a short intro with a heading', use: 'text_media' }],
    budget: { text: [{ field: 'body', words: [60, 1500] }] },
    balance: ['Runs at one reading measure; nothing beside it.']
  },
  lead_form: {
    useFor: 'The contact form, near the end of the page.',
    notFor: [],
    budget: { text: [{ field: 'intro', words: [10, 40] }] },
    balance: [
      'The heading, intro and contact details sit beside the form; keep the intro to 10–40 words. Add client quotes (testimonialIds) to fill the side under it: one stays put, 2–4 take turns. Keep their quotes within 2× of each other in length.'
    ],
    perPage: 1
  },
  collection_grid: {
    useFor:
      'A list from a collection: our services, industries, case studies or articles (posts). Use it for insights and blog posts.',
    notFor: [{ content: 'hand-picked case studies with their own sheet', use: 'case_studies' }],
    layouts: {
      list: 'Ruled rows with a photo: 3–8 entries.',
      carousel: 'Cards in a carousel: 4–12 entries, articles especially.',
      cards:
        'Articles only (collection posts with a limit): two by two, each with its cover, tags, title and author. Set limit 2 or 4. Other collections show as the list.',
      gallery:
        'Industries or services as a sideways row of tall cards: an icon, the name and a line each; the photo shows on hover. 5–12 entries. Articles and case studies show as the list.'
    },
    balance: [HEAD_BALANCE, 'Set `limit` (3, 6 or 9) so the list ends on a full row.']
  },
  case_studies: {
    useFor:
      'Our case studies, from the case studies collection, picked by id (caseStudyIds) or the latest (limit).',
    notFor: [{ content: 'a full listing of every case study', use: 'collection_grid' }],
    layouts: {
      strips: 'Paper strips on their own blue sheet: the proof section of a page, one per page.',
      carousel:
        'Cards with photos, three in view: when the page already has a strong sheet nearby.',
      showcase:
        "A row of 3–5 cards where the open one widens: its cover (or its short muted video), title, client logo, summary, a link to the case study and, with a video link, a button that plays the full video. The narrow ones show their dimmed cover and the client's logo. Every case study needs a cover; the short video is optional (under 15 seconds and 8 MB)."
    },
    budget: { refs: { field: 'caseStudyIds', count: [2, 6] } },
    balance: [
      'Use 3 or 6 in the carousel so it ends on a full view.',
      'The showcase takes 3–5 case studies (limit 3–5, or 3–5 caseStudyIds).'
    ],
    needs: ['entries in the case studies collection'],
    perPage: 1
  },
  tabs: {
    useFor:
      'Several parallel topics that each need a paragraph and a photo: domains, segments, sub-services.',
    notFor: [
      { content: 'items with one or two sentences each', use: 'cards' },
      { content: 'questions and answers', use: 'faq' }
    ],
    layouts: {
      vertical: 'Tab labels in a column on the left, the panel on the right: 4–8 tabs.',
      horizontal: 'Tabs on top: 2–5 tabs with short labels.',
      stack:
        'Stacked cards: every item is a large card (icon, title, text, button on the left, the photo on the right) and the cards stack up as the page scrolls. 3–6 items, each with a photo; the main services of a home page.'
    },
    budget: {
      items: { field: 'items', count: [3, 7], textFields: ['body'], words: [30, 90] }
    },
    balance: [
      HEAD_BALANCE,
      'Each panel is its title, its text and a photo beside it. Give every tab an image or none of them, and keep the panel texts within 2× of each other, so the section does not jump in height between tabs.',
      'Tab labels: 1–4 words.',
      'Stacked cards: give every item a photo, and an icon and a button to all or none. A numbered list in the text shows as 01–04 rows.'
    ]
  },
  accordion: {
    useFor:
      'A list of topics whose detail opens on demand: the scope of a service, what is included, with a paragraph each.',
    notFor: [
      { content: 'questions and answers', use: 'faq' },
      { content: 'items of one sentence', use: 'cards' }
    ],
    layouts: {
      split:
        'The heading, intro and a photo on the left, the list on the right: 3–8 items, when there is a photo or an intro.',
      stacked: 'The heading above the list: when there is no photo and no intro.'
    },
    budget: {
      items: { field: 'items', count: [3, 8], textFields: ['body'], words: [25, 90] },
      text: [{ field: 'intro', words: [0, 60] }]
    },
    balance: [
      'In split the left side has only what you give it: with no image and no intro it is a lone heading beside a long list. Add a photo or an intro, or use stacked.',
      'Keep the items within 2× of each other: one item much longer than the rest makes the open state jump.'
    ]
  },
  comparison: {
    useFor: 'Two or three options compared row by row.',
    notFor: [],
    budget: { items: { field: 'rows', count: [4, 10] } },
    balance: [HEAD_BALANCE, 'Keep each cell to a few words (up to 12).']
  },
  statement: {
    useFor:
      'One strong claim or figure shown very large, as a pause between dense sections (a result, a promise, a belief).',
    notFor: [
      { content: 'a customer quote with a name and role', use: 'quote' },
      { content: 'several figures', use: 'stats' }
    ],
    budget: { text: [{ field: 'statement', words: [8, 28] }] },
    balance: [
      'One sentence, under about 160 characters. Highlight the figure or the two or three words that carry it, not half the sentence.',
      'It reads as a band: give it a dark or tint tone between light sections, or spacing roomy.'
    ],
    perPage: 1
  },
  engagement: {
    useFor:
      'The ways a client can work with us (fixed price, time and materials, a dedicated team), as cards side by side.',
    notFor: [
      { content: 'options compared on many criteria', use: 'comparison' },
      { content: 'the services we offer', use: 'cards' }
    ],
    budget: {
      items: {
        field: 'models',
        count: [2, 3],
        textFields: ['tagline', 'bestFor'],
        words: [10, 40]
      },
      text: [{ field: 'intro', words: [0, 45] }]
    },
    balance: [
      HEAD_BALANCE,
      'Give every card the same parts (a tagline, a best-for line and 3–5 points of similar length) so the cards end level.',
      'With three or more, recommend one; never more than one.'
    ],
    perPage: 1
  },
  tech_stack: {
    useFor:
      'The technologies we work with, grouped (cloud, data, mobile…): each group a tab, its tools as chips.',
    notFor: [
      { content: 'partner or certification logos', use: 'logo_wall' },
      { content: 'services, each with a paragraph', use: 'cards' }
    ],
    budget: {
      items: { field: 'groups', count: [3, 6] },
      text: [{ field: 'intro', words: [0, 45] }]
    },
    balance: [
      HEAD_BALANCE,
      'Keep the groups within 2× of each other in tools (6–12 each reads best), so the panel does not jump in height between tabs.',
      'Name tools as people search for them (AWS, React Native, PostgreSQL), not in sentences.'
    ],
    perPage: 1
  },
  offices: {
    useFor:
      'Where we are: a dotted world map with a pin per office, and a card per office (its kind, city, address, phone and email).',
    notFor: [
      { content: 'a single contact address beside a form', use: 'lead_form' },
      { content: 'a map embed of one place', use: 'custom' }
    ],
    budget: {
      items: { field: 'offices', count: [2, 12] },
      text: [{ field: 'intro', words: [0, 45] }]
    },
    balance: [
      HEAD_BALANCE,
      'Give every office a latitude and longitude, so each card has its pin; a card without one stands alone.',
      'One headquarters at most; give the rest the kind that is true (delivery centre, office, partner).'
    ],
    perPage: 1
  },
  custom: {
    useFor:
      'A one-off layout no block covers (rows of columns of elements). Use a block first; custom is the last resort.',
    notFor: [{ content: 'anything a block above already covers', use: 'nothing' }],
    balance: [
      'Balance the columns: give each column of a row similar weight (a heading and text beside an image, not a paragraph beside a lone button).'
    ]
  },
  shared_section: {
    useFor:
      'A section kept in sync across pages (a section template): the same CTA or logos on many pages.',
    notFor: [],
    balance: ['Its look comes from the template.']
  }
};
