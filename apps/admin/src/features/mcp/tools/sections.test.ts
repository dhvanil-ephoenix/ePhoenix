import { BLOCK_TYPES } from '@ephoenix/content';
import { describe, expect, it } from 'vitest';
import { ActionError } from '@/lib/action-result';
import {
  addSection,
  emptySectionData,
  findSection,
  MAX_SECTIONS,
  moveSection,
  removeSection,
  updateSection,
  withSectionIds
} from './sections';

const HERO = '10000000-0000-4000-8000-000000000001';
const FAQ = '10000000-0000-4000-8000-000000000002';
const CTA = '10000000-0000-4000-8000-000000000003';
const TEMPLATE = '10000000-0000-4000-8000-0000000000a1';

function page() {
  return {
    title: 'About',
    path: '/about',
    sections: [
      { id: HERO, type: 'hero', hidden: false, data: { heading: 'Hi', intro: 'Old' } },
      { id: FAQ, type: 'faq', hidden: false, data: { heading: 'Questions', faqIds: [] } },
      { id: CTA, type: 'cta_banner', hidden: true, data: { heading: 'Talk to us' } }
    ]
  };
}

function template() {
  return {
    name: 'Promo',
    sections: [{ id: HERO, type: 'hero', hidden: false, data: { heading: 'Shared' } }]
  };
}

const ids = (p: { sections: { id: string }[] }) => p.sections.map((s) => s.id);

/** The message of the ActionError `fn` throws (anything else fails the test). */
function errorOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    if (error instanceof ActionError) return error.message;
    throw error;
  }
  throw new Error('Expected an ActionError, but nothing was thrown.');
}

describe('emptySectionData', () => {
  it('builds stored data for every block type from its empty form', () => {
    for (const type of BLOCK_TYPES) expect(typeof emptySectionData(type)).toBe('object');
    expect(emptySectionData('custom')).toMatchObject({ rows: [] });
  });
});

describe('findSection', () => {
  it('finds a section by id', () => {
    expect(findSection(page(), FAQ, 'page')).toMatchObject({ id: FAQ, type: 'faq' });
  });

  it('names the id and lists the sections when it is missing', () => {
    expect(errorOf(() => findSection(page(), 'nope', 'page'))).toMatch(
      new RegExp(`No section with id nope on this page\\. Sections: hero \\(id ${HERO}\\), faq`)
    );
  });

  it('refuses kinds without sections and malformed payloads', () => {
    expect(errorOf(() => findSection(page(), HERO, 'faq'))).toMatch(/has no sections/);
    expect(errorOf(() => findSection('x', HERO, 'page'))).toMatch(/not an object/);
    expect(errorOf(() => findSection({ sections: {} }, HERO, 'page'))).toMatch(/not a list/);
    expect(
      errorOf(() => findSection({ sections: [{ id: HERO, type: 'marquee' }] }, HERO, 'page'))
    ).toMatch(/Section 1 of the page is malformed/);
  });
});

describe('addSection', () => {
  it('appends a new section with empty stored data and a fresh id', () => {
    const before = page();
    const { payload, sectionId } = addSection(before, { type: 'quote' }, 'page');
    expect(sectionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids(payload)).toEqual([HERO, FAQ, CTA, sectionId]);
    expect(payload.sections[3]).toEqual({
      id: sectionId,
      type: 'quote',
      hidden: false,
      data: emptySectionData('quote')
    });
    expect(payload.title).toBe('About');
    expect(before).toEqual(page());
  });

  it('merges the given data over the empty data and inserts at a position', () => {
    const { payload, sectionId } = addSection(
      page(),
      { type: 'quote', data: { quote: 'Great work' }, position: 0 },
      'page'
    );
    expect(ids(payload)).toEqual([sectionId, HERO, FAQ, CTA]);
    expect(payload.sections[0]!.data).toEqual({
      ...emptySectionData('quote'),
      quote: 'Great work'
    });
  });

  it('adds to an item that has no sections yet', () => {
    const { payload } = addSection({ title: 'New' }, { type: 'hero' }, 'service');
    expect(payload.sections).toHaveLength(1);
  });

  it('refuses unknown types, bad positions and bad data', () => {
    expect(errorOf(() => addSection(page(), { type: 'marquee' }, 'page'))).toMatch(
      /Unknown section type "marquee"\. Types: hero/
    );
    expect(errorOf(() => addSection(page(), { type: 'hero', position: 4 }, 'page'))).toMatch(
      /position must be a whole number from 0 to 3; got 4/
    );
    expect(errorOf(() => addSection(page(), { type: 'hero', position: -1 }, 'page'))).toMatch(
      /position/
    );
    expect(errorOf(() => addSection(page(), { type: 'hero', data: 'x' }, 'page'))).toMatch(
      /data must be an object/
    );
  });

  it('needs a template id for a shared section', () => {
    expect(errorOf(() => addSection(page(), { type: 'shared_section' }, 'page'))).toMatch(
      /needs data\.templateId/
    );
    const { payload } = addSection(
      page(),
      { type: 'shared_section', data: { templateId: TEMPLATE } },
      'page'
    );
    expect(payload.sections[3]).toMatchObject({
      type: 'shared_section',
      data: { templateId: TEMPLATE }
    });
  });

  it(`stops at ${MAX_SECTIONS} sections`, () => {
    const full = {
      sections: Array.from({ length: MAX_SECTIONS }, (_, i) => ({
        id: `id-${i}`,
        type: 'quote',
        hidden: false,
        data: {}
      }))
    };
    expect(errorOf(() => addSection(full, { type: 'quote' }, 'page'))).toMatch(
      /at most 40 sections/
    );
  });

  it('keeps a template at exactly one section, never a shared one', () => {
    expect(errorOf(() => addSection(template(), { type: 'quote' }, 'section_template'))).toMatch(
      /exactly one section/
    );
    expect(
      errorOf(() =>
        addSection(
          { name: 'Empty', sections: [] },
          { type: 'shared_section', data: { templateId: TEMPLATE } },
          'section_template'
        )
      )
    ).toMatch(/cannot hold a shared_section/);
    const { payload } = addSection(
      { name: 'Empty', sections: [] },
      { type: 'custom' },
      'section_template'
    );
    expect(payload.sections).toHaveLength(1);
  });
});

describe('updateSection', () => {
  it('merges data shallowly', () => {
    const before = page();
    const after = updateSection(before, HERO, { data: { intro: 'New' } }, 'page');
    expect(after.sections[0]!.data).toEqual({ heading: 'Hi', intro: 'New' });
    expect(before).toEqual(page());
  });

  it('replaces data', () => {
    const after = updateSection(page(), HERO, { replaceData: { heading: 'Only' } }, 'page');
    expect(after.sections[0]!.data).toEqual({ heading: 'Only' });
  });

  it('shows and hides a section on its own', () => {
    const after = updateSection(page(), CTA, { hidden: false }, 'page');
    expect(after.sections[2]).toMatchObject({ hidden: false, data: { heading: 'Talk to us' } });
  });

  it('refuses both, neither, bad values and unknown ids', () => {
    expect(
      errorOf(() => updateSection(page(), HERO, { data: {}, replaceData: {} }, 'page'))
    ).toMatch(/not both/);
    expect(errorOf(() => updateSection(page(), HERO, {}, 'page'))).toMatch(/Nothing to change/);
    expect(errorOf(() => updateSection(page(), HERO, { data: [] }, 'page'))).toMatch(
      /data must be an object/
    );
    expect(
      errorOf(() => updateSection(page(), HERO, { hidden: 'yes' as unknown as boolean }, 'page'))
    ).toMatch(/true or false/);
    expect(errorOf(() => updateSection(page(), 'gone', { hidden: true }, 'page'))).toMatch(
      /No section with id gone/
    );
  });

  it('keeps a shared section pointing at a template', () => {
    const { payload, sectionId } = addSection(
      page(),
      { type: 'shared_section', data: { templateId: TEMPLATE } },
      'page'
    );
    expect(errorOf(() => updateSection(payload, sectionId, { replaceData: {} }, 'page'))).toMatch(
      /needs data\.templateId/
    );
  });
});

describe('moveSection', () => {
  it('moves a section up or down', () => {
    const before = page();
    expect(ids(moveSection(before, CTA, 0, 'page'))).toEqual([CTA, HERO, FAQ]);
    expect(ids(moveSection(before, HERO, 2, 'page'))).toEqual([FAQ, CTA, HERO]);
    expect(ids(moveSection(before, FAQ, 1, 'page'))).toEqual([HERO, FAQ, CTA]);
    expect(before).toEqual(page());
  });

  it('refuses out-of-range indexes instead of clamping', () => {
    expect(errorOf(() => moveSection(page(), HERO, 3, 'page'))).toMatch(
      /to_index must be a whole number from 0 to 2; got 3/
    );
    expect(errorOf(() => moveSection(page(), HERO, 1.5, 'page'))).toMatch(/to_index/);
    expect(errorOf(() => moveSection(page(), 'gone', 0, 'page'))).toMatch(
      /No section with id gone/
    );
  });
});

describe('removeSection', () => {
  it('removes a section', () => {
    const before = page();
    expect(ids(removeSection(before, FAQ, 'page'))).toEqual([HERO, CTA]);
    expect(before).toEqual(page());
  });

  it("refuses unknown ids and a template's one section", () => {
    expect(errorOf(() => removeSection(page(), 'gone', 'page'))).toMatch(/No section with id gone/);
    expect(errorOf(() => removeSection(template(), HERO, 'section_template'))).toMatch(
      /exactly one section/
    );
  });
});

describe('withSectionIds', () => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('gives sections without an id a new one and keeps existing ids', () => {
    const before = {
      title: 'New',
      sections: [
        { type: 'hero', data: {} },
        { id: '', type: 'quote', data: {} },
        { id: HERO, type: 'faq', data: {} }
      ]
    };
    const after = withSectionIds(before) as { sections: { id: string }[] };
    expect(after.sections[0]!.id).toMatch(uuid);
    expect(after.sections[1]!.id).toMatch(uuid);
    expect(after.sections[2]!.id).toBe(HERO);
    expect(before.sections[0]).not.toHaveProperty('id');
  });

  it("fills a custom section's row, column and element ids", () => {
    const after = withSectionIds({
      sections: [
        {
          type: 'custom',
          data: { rows: [{ layout: '1', columns: [{ elements: [{ type: 'heading' }] }] }] }
        }
      ]
    }) as {
      sections: {
        id: string;
        data: { rows: { id: string; columns: { id: string; elements: { id: string }[] }[] }[] };
      }[];
    };
    const row = after.sections[0]!.data.rows[0]!;
    expect(row.id).toMatch(uuid);
    expect(row.columns[0]!.id).toMatch(uuid);
    expect(row.columns[0]!.elements[0]!.id).toMatch(uuid);
  });

  it('leaves a payload without a sections list alone', () => {
    const payload = { title: 'x' };
    expect(withSectionIds(payload)).toBe(payload);
  });
});
