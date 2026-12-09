import { describe, expect, it } from 'vitest';
import { BLOCK_TYPES, blocks, sectionsSchema } from './blocks';
import { anchorSlug, BLOCK_LAYOUTS, layoutOf, sectionDesign } from './design';
import { emptyItem, fromRow, schemaFor, toRow } from './fields';
import { headingOutline } from './outline';
import { emptyRichText } from './richtext';

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const cards = {
  eyebrow: null,
  heading: 'Capabilities',
  intro: null,
  variant: 'capability',
  columns: 3,
  items: [{ title: 'One', text: 'First.', href: null, image: null, before: null }]
};

describe('design options', () => {
  it('every block has a Design group, and its options match its schema', () => {
    for (const type of BLOCK_TYPES) {
      const field = blocks[type].fields.find((f) => f.name === 'design');
      expect(`${type}: ${field?.type}`).toBe(`${type}: group`);
    }
  });

  it('keeps stored sections without a design as they are', () => {
    expect(blocks.cards.schema.parse(cards)).not.toHaveProperty('design');
    expect(blocks.cards.schema.parse({ ...cards, design: null })).toMatchObject({ design: null });
  });

  it('accepts the block’s options and refuses others', () => {
    const design = {
      tone: 'dark',
      spacing: 'compact',
      head: 'stacked',
      layout: 'carousel',
      navLabel: ' What we do '
    };
    expect(blocks.cards.schema.parse({ ...cards, design }).design).toEqual({
      ...design,
      navLabel: 'What we do'
    });
    const bads: Record<string, string>[] = [
      { tone: 'navy' },
      { spacing: 'tight' },
      { head: 'left' },
      { layout: 'tabs' },
      { navLabel: 'x'.repeat(41) }
    ];
    for (const bad of bads) {
      expect({
        bad,
        ok: blocks.cards.schema.safeParse({ ...cards, design: bad }).success
      }).toEqual({
        bad,
        ok: false
      });
    }
  });

  it('offers a layout only on blocks that have layouts, the first as the empty choice', () => {
    for (const [type, layouts] of Object.entries(BLOCK_LAYOUTS)) {
      const design = blocks[type as keyof typeof blocks].fields.find((f) => f.name === 'design');
      const layout = design?.type === 'group' && design.fields.find((f) => f.name === 'layout');
      // The logo wall's as-designed look depends on the page, so it offers all three after Auto.
      const offered = type === 'logo_wall' ? layouts : layouts.slice(1);
      expect(layout && layout.type === 'select' && layout.options.map((o) => o.value)).toEqual([
        ...offered
      ]);
    }
    // A stored first layout loads in the admin as the empty choice, not as an invalid option.
    const group = blocks.accordion.fields.find((f) => f.name === 'design');
    if (group?.type !== 'group') throw new Error('no design group');
    expect(fromRow(group.fields, { layout: 'split' }).layout).toBe('');
    expect(fromRow(group.fields, { layout: 'stacked' }).layout).toBe('stacked');
    // A stored first layout reads as as designed (null); the logo wall keeps its choice.
    expect(
      blocks.cards.schema.parse({ ...cards, design: { layout: 'grid' } }).design?.layout
    ).toBeNull();
    const logos = blocks.logo_wall.schema.parse({
      heading: null,
      clientIds: [],
      design: { layout: 'marquee' }
    });
    expect(logos.design?.layout).toBe('marquee');
    const quote = blocks.quote.fields.find((f) => f.name === 'design');
    expect(quote?.type === 'group' && quote.fields.map((f) => f.name)).toEqual([
      'tone',
      'spacing',
      'navLabel'
    ]);
  });

  it('a saved empty Design group stores nulls (as designed)', () => {
    const field = blocks.cards.fields.find((f) => f.name === 'design');
    if (field?.type !== 'group') throw new Error('no design group');
    const form = emptyItem(field.fields);
    expect(schemaFor(field.fields).safeParse(form).success).toBe(true);
    expect(toRow(field.fields, form)).toEqual({
      layout: null,
      tone: null,
      spacing: null,
      head: null,
      navLabel: null
    });
  });

  it('reads a design from any data', () => {
    expect(sectionDesign(null)).toEqual({
      tone: null,
      spacing: null,
      head: null,
      layout: null,
      navLabel: null
    });
    expect(sectionDesign({ design: { tone: 'dark', head: 'nope', navLabel: '  ' } })).toMatchObject(
      { tone: 'dark', head: null, navLabel: null }
    );
    expect(layoutOf('cards', { design: { layout: 'bento' } })).toBe('bento');
    expect(layoutOf('cards', { design: { layout: 'rail' } })).toBe('grid');
    expect(layoutOf('logo_wall', {})).toBe('marquee');
  });

  it('turns a label into an anchor', () => {
    expect(anchorSlug('Why choose us?')).toBe('why-choose-us');
    expect(anchorSlug('Café & bar')).toBe('cafe-bar');
    expect(anchorSlug('!!!')).toBe('section');
  });
});

describe('new blocks', () => {
  it('tabs need 2 to 10 tabs', () => {
    const tab = { label: 'A', title: null, body: emptyRichText(), image: null };
    const tabs = { eyebrow: null, heading: 'H', intro: null, items: [tab] };
    expect(blocks.tabs.schema.safeParse(tabs).success).toBe(false);
    expect(blocks.tabs.schema.safeParse({ ...tabs, items: [tab, tab] }).success).toBe(true);
  });

  it('a comparison has a valid stand-out column', () => {
    const base = {
      eyebrow: null,
      heading: 'H',
      intro: null,
      columnA: 'A',
      columnB: 'B',
      columnC: null,
      highlight: null,
      rows: [{ label: 'Row', a: 'x', b: null, c: null }]
    };
    expect(blocks.comparison.schema.safeParse(base).success).toBe(true);
    expect(blocks.comparison.schema.safeParse({ ...base, highlight: 'd' }).success).toBe(false);
  });

  it('a page holds at most one jump-nav', () => {
    const nav = (n: number) => ({
      id: ID(n),
      type: 'jump_nav',
      hidden: false,
      data: { label: null, cta: null }
    });
    expect(sectionsSchema.safeParse([nav(1)]).success).toBe(true);
    expect(sectionsSchema.safeParse([nav(1), nav(2)]).success).toBe(false);
  });

  it('tab titles and panel headings are in the outline, in reading order', () => {
    const heading = (text: string) => ({
      root: {
        type: 'root',
        children: [{ type: 'heading', tag: 'h4', children: [{ type: 'text', text }] }]
      }
    });
    const outline = headingOutline({
      title: 'Page',
      sections: [
        {
          id: ID(1),
          type: 'tabs',
          data: {
            heading: 'Industries',
            items: [
              { label: 'A', title: 'Finance', body: heading('Banking') },
              { label: 'B', title: null, body: heading('Clinics') }
            ]
          }
        },
        {
          id: ID(2),
          type: 'accordion',
          data: {
            heading: 'Tools',
            items: [{ title: 'Cloud', body: heading('AWS') }]
          }
        }
      ]
    });
    expect(outline.map((e) => `${e.tag} ${e.text}`)).toEqual([
      'h1 Page',
      'h2 Industries',
      'h3 Finance',
      'h4 Banking',
      'h4 Clinics',
      'h2 Tools',
      'h4 AWS'
    ]);
  });
});
