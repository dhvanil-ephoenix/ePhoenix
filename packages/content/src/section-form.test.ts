import { describe, expect, it } from 'vitest';
import { BLOCK_TYPES, blockRegistry } from './blocks';
import { customBlockSchema, ELEMENT_TYPES } from './custom';
import { customFromRow, customToRow, newElement, newRow, sectionForm } from './section-form';

const MEDIA = '00000000-0000-4000-8000-0000000000aa';
let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const base = { align: null, hideOn: null, motion: null };
const rich = {
  root: {
    type: 'root',
    children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Body' }] }]
  }
};

/** A stored custom section with one element of every type. */
const stored = customBlockSchema.parse({
  name: 'Everything',
  style: { background: 'photo', photo: MEDIA, spacing: 'loose', width: 'wide', align: 'center' },
  rows: [
    {
      id: id(),
      layout: '1-2',
      gap: 'tight',
      valign: 'end',
      phoneOrder: 'reverse',
      columns: [
        {
          id: id(),
          elements: [
            {
              type: 'heading',
              id: id(),
              ...base,
              align: 'end',
              text: 'Hi',
              tag: 'h3',
              size: 'small',
              colour: 'muted'
            },
            { type: 'eyebrow', id: id(), ...base, text: 'New' },
            { type: 'text', id: id(), ...base, body: rich },
            {
              type: 'image',
              id: id(),
              ...base,
              hideOn: 'desktop',
              image: MEDIA,
              cut: 'c',
              tint: true,
              ratio: '16:9',
              focal: { x: 10, y: 90 },
              caption: 'Cap',
              href: '/about'
            },
            {
              type: 'button',
              id: id(),
              ...base,
              label: 'Go',
              href: 'https://example.com',
              variant: 'outline'
            }
          ]
        },
        {
          id: id(),
          elements: [
            { type: 'list', id: id(), ...base, items: ['A', 'B'], style: 'number' },
            { type: 'stat', id: id(), ...base, value: '9', label: 'Nine' },
            { type: 'quote', id: id(), ...base, motion: 'none', text: 'Q', cite: null },
            { type: 'video', id: id(), ...base, url: 'https://vimeo.com/1234', title: 'V' },
            {
              type: 'embed',
              id: id(),
              ...base,
              url: 'https://calendly.com/x',
              title: 'E',
              height: 'short'
            },
            { type: 'arrow', id: id(), ...base, direction: 'right', length: 'short' },
            { type: 'divider', id: id(), ...base },
            { type: 'spacer', id: id(), ...base, size: 's' },
            {
              type: 'cards',
              id: id(),
              ...base,
              columns: 4,
              titleTag: null,
              items: [{ image: null, title: 'T', text: null, href: null }]
            }
          ]
        }
      ]
    }
  ]
});

describe('custom section form', () => {
  it('covers every element type in its sample', () => {
    const types = new Set(
      stored.rows.flatMap((r) => r.columns.flatMap((c) => c.elements.map((e) => e.type)))
    );
    expect([...types].sort()).toEqual([...ELEMENT_TYPES].sort());
  });

  it('round-trips stored → form → stored unchanged', () => {
    const form = customFromRow(stored);
    expect(sectionForm('custom').schema.safeParse(form).success).toBe(true);
    // A saved form also stores the Design group, its jump-nav label left empty.
    expect(customBlockSchema.parse(customToRow(form))).toEqual({
      ...stored,
      design: { navLabel: null }
    });
  });

  it('drops elements of unknown types when loading', () => {
    const tampered = structuredClone(stored) as { rows: { columns: { elements: unknown[] }[] }[] };
    tampered.rows[0]!.columns[0]!.elements.push({ type: 'script', id: id() });
    const form = customFromRow(tampered) as { rows: { columns: { elements: unknown[] }[] }[] };
    expect(form.rows[0]!.columns[0]!.elements).toHaveLength(5);
  });

  it('makes new rows and elements that save once filled in', () => {
    const row = newRow('1-1-1') as { columns: { elements: unknown[] }[] };
    expect(row.columns).toHaveLength(3);
    const heading = { ...newElement('heading'), text: 'Hello' };
    row.columns[0]!.elements.push(heading, newElement('divider'));
    const form = { ...sectionForm('custom').empty(), rows: [row] };
    expect(sectionForm('custom').schema.safeParse(form).success).toBe(true);
    expect(customBlockSchema.safeParse(customToRow(form)).success).toBe(true);
  });
});

describe('sectionForm', () => {
  it('gives every block type a form whose empty value fits its rules', () => {
    for (const type of BLOCK_TYPES) {
      const form = sectionForm(type);
      expect(form.fromRow(form.toRow(form.empty()))).toBeTypeOf('object');
      expect(blockRegistry[type]).toBeDefined();
    }
  });
});

describe('section templates', () => {
  it('hold exactly one section, never a shared one', async () => {
    const { sectionTemplateSchema } = await import('./catalog');
    const section = { id: id(), type: 'custom', hidden: false, data: stored };
    expect(sectionTemplateSchema.safeParse({ name: 'Promo', sections: [section] }).success).toBe(
      true
    );
    expect(sectionTemplateSchema.safeParse({ name: 'Promo', sections: [] }).success).toBe(false);
    expect(
      sectionTemplateSchema.safeParse({
        name: 'Promo',
        sections: [section, { ...section, id: id() }]
      }).success
    ).toBe(false);
    const shared = { id: id(), type: 'shared_section', hidden: false, data: { templateId: id() } };
    expect(sectionTemplateSchema.safeParse({ name: 'Loop', sections: [shared] }).success).toBe(
      false
    );
  });

  it('copy a section with new ids all the way down', async () => {
    const { copySection } = await import('./section-form');
    const section = { id: id(), type: 'custom', hidden: false, data: stored };
    const copy = copySection(section);
    const ids = (s: typeof section) => [
      s.id,
      ...s.data.rows.flatMap((r) => [
        r.id,
        ...r.columns.flatMap((c) => [c.id, ...c.elements.map((e) => e.id)])
      ])
    ];
    const before = ids(section);
    const after = ids(copy);
    expect(after).toHaveLength(before.length);
    expect(after.some((value) => before.includes(value))).toBe(false);
    expect(customBlockSchema.parse(copy.data).rows[0]!.columns[0]!.elements[0]!.type).toBe(
      'heading'
    );
  });
});
