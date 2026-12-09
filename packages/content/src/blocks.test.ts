import { describe, expect, it } from 'vitest';
import {
  BLOCK_TYPES,
  blocks,
  cardsBlockSchema,
  faqBlockSchema,
  heroBlockSchema,
  processBlockSchema,
  sectionSchema,
  sectionsSchema,
  upgradeLeadForm
} from './blocks';
import { emptyItem, fromRow, schemaFor, toRow } from './fields';
import { sectionForm } from './section-form';
import { emptyRichText } from './richtext';

const MEDIA = '00000000-0000-4000-8000-0000000000aa';
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const link = { label: 'Contact', href: '/contact' };

/** One valid stored value per block type. */
const samples = {
  hero: {
    eyebrow: null,
    headline: 'Software that ships',
    highlight: 'ships',
    subline: 'From idea to production.',
    primaryCta: link,
    secondaryCta: null,
    image: MEDIA,
    focal: { x: 40, y: 60 },
    slides: [
      {
        label: 'Our work',
        headline: 'Platforms in production',
        text: null,
        image: MEDIA,
        focal: null,
        link: { label: 'See our work', href: '/case-studies' }
      }
    ],
    messages: ['AI agents', 'Cloud'],
    proof: [{ icon: 'star', text: 'Rated 4.9' }]
  },
  logo_wall: { heading: null, clientIds: [] },
  stats: { heading: 'In numbers', statIds: [ID(1), ID(2)] },
  highlights: {
    heading: 'What we do',
    intro: null,
    items: [{ title: 'AI', text: 'Agents and models.', href: '/services' }]
  },
  cards: {
    eyebrow: null,
    heading: 'Capabilities',
    intro: null,
    variant: 'capability',
    columns: 3,
    items: [{ title: 'One', text: 'First.', href: null, image: null, before: null }]
  },
  process: {
    heading: 'How',
    intro: null,
    steps: [
      { title: 'Plan', text: 'Scope it.' },
      { title: 'Build', text: 'Ship it.' }
    ]
  },
  text_media: { heading: 'About', body: emptyRichText(), image: null, imageSide: 'left' },
  quote: { quote: 'Engineers, not salespeople.', attribution: null },
  testimonials: { heading: null, intro: null, testimonialIds: [] },
  faq: { heading: 'Questions', intro: null, faqIds: [ID(3)] },
  team: { heading: 'Team', intro: null, memberIds: [] },
  cta_banner: { heading: 'Ready?', text: null, cta: link, secondary: null, image: null },
  rich_text: { body: emptyRichText() },
  lead_form: {
    heading: 'Let us talk',
    intro: null,
    submitLabel: 'Send',
    successMessage: 'Thanks, we will reply soon.',
    showContact: true,
    testimonialIds: []
  },
  collection_grid: {
    heading: 'Services',
    intro: null,
    collection: 'services',
    groupByCategory: true,
    limit: null
  },
  case_studies: {
    heading: 'Case studies',
    intro: null,
    caseStudyIds: ['00000000-0000-4000-8000-000000000001'],
    limit: 6
  },
  custom: {
    name: 'Promo',
    style: { background: 'sheet', photo: null, spacing: 'normal', width: 'normal', align: 'start' },
    rows: [
      {
        id: '00000000-0000-4000-8000-0000000000c1',
        layout: '1',
        gap: 'normal',
        valign: 'start',
        phoneOrder: 'normal',
        columns: [
          {
            id: '00000000-0000-4000-8000-0000000000c2',
            elements: [
              {
                type: 'heading',
                id: '00000000-0000-4000-8000-0000000000c3',
                align: null,
                hideOn: null,
                motion: null,
                text: 'Built by you',
                tag: 'h2',
                size: null,
                colour: null
              }
            ]
          }
        ]
      }
    ]
  },
  tabs: {
    eyebrow: null,
    heading: 'Industries',
    intro: null,
    items: [
      { label: 'Finance', title: null, body: emptyRichText(), image: null, icon: null, link: null },
      {
        label: 'Health',
        title: 'Healthcare',
        body: emptyRichText(),
        image: MEDIA,
        icon: MEDIA,
        link: { label: 'See healthcare', href: '/industries/healthcare' }
      }
    ]
  },
  accordion: {
    eyebrow: 'Technologies',
    heading: 'Tools we use',
    intro: null,
    image: null,
    firstOpen: true,
    items: [{ title: 'Cloud-native', body: emptyRichText() }]
  },
  comparison: {
    eyebrow: null,
    heading: 'Product vs project',
    intro: null,
    columnA: 'Project-centric',
    columnB: 'Product-centric',
    columnC: null,
    highlight: 'b',
    rows: [{ label: 'Focus', a: 'Scope', b: 'Outcomes', c: null }]
  },
  statement: {
    eyebrow: null,
    statement: 'Teams ship 40% faster in their first quarter with us.',
    highlight: '40% faster',
    source: 'Average across recent projects',
    link: null
  },
  engagement: {
    eyebrow: 'Ways to work',
    heading: 'Pick the model that fits',
    intro: null,
    models: [
      {
        name: 'Fixed price',
        tagline: 'A set scope for a set price',
        bestFor: 'Well-defined projects',
        points: ['Clear budget', 'Agreed milestones'],
        link: null,
        recommended: false
      },
      {
        name: 'Dedicated team',
        tagline: null,
        bestFor: null,
        points: [],
        link,
        recommended: true
      }
    ]
  },
  tech_stack: {
    eyebrow: null,
    heading: 'Our stack',
    intro: null,
    groups: [
      {
        name: 'Cloud',
        icon: '00000000-0000-4000-8000-0000000000c1',
        summary: 'Where it runs',
        tools: ['AWS', 'Azure']
      },
      { name: 'Data', icon: null, summary: null, tools: ['PostgreSQL'] }
    ]
  },
  offices: {
    eyebrow: null,
    heading: 'Where we are',
    intro: null,
    offices: [
      {
        city: 'London',
        country: 'United Kingdom',
        kind: 'hq',
        address: '1 Example Street',
        phone: '+44 20 0000 0000',
        email: 'hello@example.com',
        lat: 51.5072,
        lng: -0.1276
      },
      {
        city: 'Pune',
        country: 'India',
        kind: 'delivery',
        address: null,
        phone: null,
        email: null,
        lat: null,
        lng: null
      }
    ]
  },
  jump_nav: { label: 'On this page', cta: link },
  shared_section: { templateId: '00000000-0000-4000-8000-0000000000d1' }
} as const;

describe('block schemas', () => {
  it.each(BLOCK_TYPES)('%s accepts a valid value unchanged', (type) => {
    expect(blocks[type].schema.parse(samples[type])).toEqual(samples[type]);
  });

  // A custom section's rows are edited by the page builder's custom section editor, not the
  // generic form; only its look is.
  it.each(BLOCK_TYPES.filter((type) => type !== 'custom'))(
    '%s round-trips through its admin form',
    (type) => {
      const def = blocks[type];
      const form = fromRow(def.fields, samples[type]);
      expect(schemaFor(def.fields).safeParse(form).success).toBe(true);
      // A saved form stores the heading options it left empty as null ("as designed").
      // and its Design group with every option left as designed.
      const asDesigned: Record<string, unknown> = Object.fromEntries(
        def.fields
          .filter((f) => ['headingTag', 'headingSize', 'itemTag'].includes(f.name))
          .map((f) => [f.name, null])
      );
      const design = def.fields.find((f) => f.name === 'design');
      if (design?.type === 'group') {
        asDesigned.design = Object.fromEntries(design.fields.map((f) => [f.name, null]));
      }
      expect(def.schema.parse(toRow(def.fields, form))).toEqual({
        ...samples[type],
        ...asDesigned
      });
    }
  );

  it('accepts heading tags and sizes, and refuses others', () => {
    const cards = { ...samples.cards, headingTag: 'h3', headingSize: 'small', itemTag: 'h4' };
    expect(blocks.cards.schema.parse(cards)).toMatchObject({
      headingTag: 'h3',
      headingSize: 'small',
      itemTag: 'h4'
    });
    expect(blocks.cards.schema.safeParse({ ...cards, headingTag: 'div' }).success).toBe(false);
    expect(blocks.cards.schema.safeParse({ ...cards, headingSize: 'huge' }).success).toBe(false);
    // An item title is never the page's h1.
    expect(blocks.cards.schema.safeParse({ ...cards, itemTag: 'h1' }).success).toBe(false);
    expect(blocks.hero.schema.parse({ ...samples.hero, headingTag: 'h2' }).headingTag).toBe('h2');
  });

  it('needs two more panels for the photo-panels hero, and none for the standard one', () => {
    const panels = { ...samples.hero, design: { layout: 'panels' } };
    expect(blocks.hero.schema.safeParse(panels).success).toBe(false);
    const slide = samples.hero.slides[0];
    expect(blocks.hero.schema.safeParse({ ...panels, slides: [slide, slide] }).success).toBe(true);
    expect(
      blocks.hero.schema.safeParse({ ...panels, slides: [slide, slide, slide, slide, slide] })
        .success
    ).toBe(false);
    const { slides: _none, ...stored } = samples.hero as Record<string, unknown>;
    expect(blocks.hero.schema.parse(stored).slides).toEqual([]);
  });

  it('reads a lead form stored with one quote as a list of quotes', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    // As stored before: one quote id, no list.
    const { testimonialIds: _list, ...old } = samples.lead_form as Record<string, unknown>;
    const one = blocks.lead_form.schema.parse({ ...old, testimonialId: id });
    expect(one).toMatchObject({ testimonialIds: [id] });
    expect(one).not.toHaveProperty('testimonialId');
    expect(blocks.lead_form.schema.parse({ ...old, testimonialId: null }).testimonialIds).toEqual(
      []
    );
    // The list wins when both are stored.
    expect(
      blocks.lead_form.schema.parse({ ...samples.lead_form, testimonialId: id, testimonialIds: [] })
        .testimonialIds
    ).toEqual([]);
    expect(upgradeLeadForm(null)).toBeNull();
    expect(sectionForm('lead_form').fromRow({ ...old, testimonialId: id })).toMatchObject({
      testimonialIds: [id]
    });
    const seven = Array.from({ length: 7 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);
    expect(
      blocks.lead_form.schema.safeParse({ ...samples.lead_form, testimonialIds: seven }).success
    ).toBe(false);
  });

  it('stores empty optional strings as null', () => {
    const parsed = heroBlockSchema.parse({ ...samples.hero, eyebrow: '  ', subline: '' });
    expect(parsed.eyebrow).toBeNull();
    expect(parsed.subline).toBeNull();
  });

  it('requires the highlight to be part of the headline', () => {
    expect(heroBlockSchema.safeParse({ ...samples.hero, highlight: 'Ships' }).success).toBe(false);
  });

  it('enforces the hero limits', () => {
    expect(
      heroBlockSchema.safeParse({ ...samples.hero, messages: ['a', 'b', 'c', 'd'] }).success
    ).toBe(false);
    expect(heroBlockSchema.safeParse({ ...samples.hero, messages: ['x'.repeat(49)] }).success).toBe(
      false
    );
    expect(heroBlockSchema.safeParse({ ...samples.hero, image: null }).success).toBe(false);
    expect(heroBlockSchema.safeParse({ ...samples.hero, focal: { x: 101, y: 0 } }).success).toBe(
      false
    );
    expect(
      heroBlockSchema.safeParse({
        ...samples.hero,
        proof: Array(7).fill({ icon: 'check', text: 'x' })
      }).success
    ).toBe(false);
  });

  it('enforces list sizes', () => {
    expect(cardsBlockSchema.safeParse({ ...samples.cards, items: [] }).success).toBe(false);
    expect(cardsBlockSchema.safeParse({ ...samples.cards, columns: 5 }).success).toBe(false);
    expect(
      processBlockSchema.safeParse({ ...samples.process, steps: [samples.process.steps[0]] })
        .success
    ).toBe(false);
    expect(faqBlockSchema.safeParse({ ...samples.faq, faqIds: [] }).success).toBe(false);
    expect(faqBlockSchema.safeParse({ ...samples.faq, faqIds: [ID(3), ID(3)] }).success).toBe(
      false
    );
  });

  it('refuses unsafe links inside blocks', () => {
    expect(
      blocks.highlights.schema.safeParse({
        ...samples.highlights,
        items: [{ title: 'x', text: 'y', href: 'javascript:alert(1)' }]
      }).success
    ).toBe(false);
  });

  it('builds a valid new block from an empty form once required fields are filled', () => {
    const form = { ...emptyItem(blocks.quote.fields), quote: 'Hello' };
    expect(blocks.quote.schema.parse(toRow(blocks.quote.fields, form))).toEqual({
      quote: 'Hello',
      attribution: null,
      design: { tone: null, spacing: null, navLabel: null }
    });
  });
});

describe('sectionSchema', () => {
  it('validates data by type', () => {
    expect(
      sectionSchema.safeParse({ id: ID(9), type: 'quote', hidden: false, data: samples.quote })
        .success
    ).toBe(true);
    expect(
      sectionSchema.safeParse({ id: ID(9), type: 'quote', hidden: false, data: samples.faq })
        .success
    ).toBe(false);
    expect(
      sectionSchema.safeParse({ id: ID(9), type: 'carousel', hidden: false, data: {} }).success
    ).toBe(false);
  });

  it('defaults hidden to false', () => {
    expect(sectionSchema.parse({ id: ID(9), type: 'quote', data: samples.quote }).hidden).toBe(
      false
    );
  });

  it('refuses duplicate section ids', () => {
    const section = { id: ID(9), type: 'quote', hidden: false, data: samples.quote };
    expect(sectionsSchema.safeParse([section, section]).success).toBe(false);
  });
});
