import { describe, expect, it } from 'vitest';
import { diffPayload } from './diff';

const HERO = '11111111-1111-4111-8111-111111111111';
const CTA = '22222222-2222-4222-8222-222222222222';
const FAQ = '33333333-3333-4333-8333-333333333333';
const QUOTE = '44444444-4444-4444-8444-444444444444';

const hero = () => ({
  id: HERO,
  type: 'hero',
  hidden: false,
  data: {
    headline: 'We build software',
    subline: 'Product engineering for growing teams.',
    highlight: ['software'],
    cta: { label: 'Talk to us', href: '/contact' }
  }
});
const cta = () => ({
  id: CTA,
  type: 'cta_banner',
  hidden: false,
  data: {
    heading: 'Ready to start?',
    text: null,
    cta: { label: 'Book a call', href: '/contact' },
    secondary: null
  }
});
const faq = () => ({
  id: FAQ,
  type: 'faq',
  hidden: false,
  data: { heading: 'Questions', faqIds: [] as string[] }
});

const page = () => ({
  title: 'About us',
  path: '/about',
  seo: { title: null, description: 'Who we are.', og_image_media_id: null, noindex: false },
  sections: [hero(), cta(), faq()]
});

describe('diffPayload', () => {
  it('gives [] for identical input', () => {
    expect(diffPayload(page(), page())).toEqual([]);
    expect(diffPayload(null, null)).toEqual([]);
  });

  it('reports a nested field change with its path', () => {
    const after = page();
    after.seo.description = 'Who we are and how we work.';
    expect(diffPayload(page(), after)).toEqual([
      {
        path: ['seo', 'description'],
        change: 'changed',
        before: 'Who we are.',
        after: 'Who we are and how we work.'
      }
    ]);
  });

  it('reports added and removed keys, treating undefined as missing and null as a value', () => {
    const before = { ...page(), legacy: 'old' } as Record<string, unknown>;
    const after = { ...page(), extra: { note: 'new' }, gone: undefined } as Record<string, unknown>;
    expect(diffPayload(before, after)).toEqual([
      { path: ['extra'], change: 'added', after: { note: 'new' } },
      { path: ['legacy'], change: 'removed', before: 'old' }
    ]);

    const nulled = page();
    (nulled.seo as Record<string, unknown>).description = null;
    expect(diffPayload(page(), nulled)).toEqual([
      { path: ['seo', 'description'], change: 'changed', before: 'Who we are.', after: null }
    ]);
  });

  it('matches sections by id: added, removed', () => {
    const quote = { id: QUOTE, type: 'quote', hidden: false, data: { text: 'Great team.' } };
    const after = { ...page(), sections: [hero(), quote, faq()] };
    expect(diffPayload(page(), after)).toEqual([
      { path: ['sections', { id: QUOTE }], change: 'added', after: quote },
      { path: ['sections', { id: CTA }], change: 'removed', before: cta() }
    ]);
  });

  it('reports only the section that was dragged as moved, with its indexes', () => {
    const after = { ...page(), sections: [faq(), hero(), cta()] };
    expect(diffPayload(page(), after)).toEqual([
      { path: ['sections', { id: FAQ }], change: 'moved', from: 2, to: 0 }
    ]);
  });

  it('lists changes inside a moved section after the move', () => {
    const moved = hero();
    moved.data.headline = 'We build products';
    moved.hidden = true;
    const after = { ...page(), sections: [cta(), faq(), moved] };
    expect(diffPayload(page(), after)).toEqual([
      { path: ['sections', { id: HERO }], change: 'moved', from: 0, to: 2 },
      { path: ['sections', { id: HERO }, 'hidden'], change: 'changed', before: false, after: true },
      {
        path: ['sections', { id: HERO }, 'data', 'headline'],
        change: 'changed',
        before: 'We build software',
        after: 'We build products'
      }
    ]);
  });

  it('compares arrays without ids as one value', () => {
    const highlighted = hero();
    highlighted.data.highlight = ['software', 'teams'];
    const linked = faq();
    linked.data.faqIds = ['a', 'b'];
    const after = { ...page(), sections: [highlighted, cta(), linked] };
    expect(diffPayload(page(), after)).toEqual([
      {
        path: ['sections', { id: HERO }, 'data', 'highlight'],
        change: 'changed',
        before: ['software'],
        after: ['software', 'teams']
      },
      {
        path: ['sections', { id: FAQ }, 'data', 'faqIds'],
        change: 'changed',
        before: [],
        after: ['a', 'b']
      }
    ]);
  });

  it('gives one entry at [] when the item was created or deleted', () => {
    expect(diffPayload(null, page())).toEqual([{ path: [], change: 'added', after: page() }]);
    expect(diffPayload(page(), undefined)).toEqual([
      { path: [], change: 'removed', before: page() }
    ]);
  });

  it('orders entries by the document order of after, removals last', () => {
    const quote = { id: QUOTE, type: 'quote', hidden: false, data: { text: 'Great team.' } };
    const edited = faq();
    edited.data.heading = 'FAQ';
    const after = {
      sections: [edited, quote, hero()],
      title: 'About',
      path: '/about-us',
      seo: page().seo
    };
    const changes = diffPayload(page(), after).map((entry) => [entry.change, entry.path]);
    expect(changes).toEqual([
      ['changed', ['sections', { id: FAQ }, 'data', 'heading']],
      ['added', ['sections', { id: QUOTE }]],
      ['moved', ['sections', { id: HERO }]],
      ['removed', ['sections', { id: CTA }]],
      ['changed', ['title']],
      ['changed', ['path']]
    ]);
    expect(diffPayload(page(), after)).toEqual(diffPayload(page(), after));
  });
});

describe('nothing is not a change', () => {
  it('treats missing, undefined and null as the same', () => {
    const before = { seo: { title: 'About' } };
    const after = { seo: { title: 'About', llms_intro: null, indexnow_key: undefined } };
    expect(diffPayload(before, after)).toEqual([]);
    expect(diffPayload(after, before)).toEqual([]);
  });

  it('treats an object of nothing like a missing key', () => {
    const before = { title: 'Settings' };
    const after = { title: 'Settings', analytics: { ga4_id: null, gtm_id: null }, extra: {} };
    expect(diffPayload(before, after)).toEqual([]);
  });

  it('still reports a value appearing, going or turning null', () => {
    expect(diffPayload({ a: null }, { a: 'x' })).toEqual([
      { path: ['a'], change: 'changed', before: null, after: 'x' }
    ]);
    expect(diffPayload({ a: 'x' }, { a: null })).toEqual([
      { path: ['a'], change: 'changed', before: 'x', after: null }
    ]);
    expect(diffPayload({}, { analytics: { ga4_id: 'G-1', gtm_id: null } })).toEqual([
      { path: ['analytics'], change: 'added', after: { ga4_id: 'G-1', gtm_id: null } }
    ]);
    expect(diffPayload({ analytics: { ga4_id: 'G-1' } }, {})).toEqual([
      { path: ['analytics'], change: 'removed', before: { ga4_id: 'G-1' } }
    ]);
    expect(diffPayload({ analytics: { ga4_id: null } }, { analytics: { ga4_id: 'G-1' } })).toEqual([
      { path: ['analytics', 'ga4_id'], change: 'changed', before: null, after: 'G-1' }
    ]);
  });

  it('ignores an id that only one side carries, but not a changed id', () => {
    const live = { id: HERO, question: 'NDA?', answer: 'Yes.' };
    const stored = { question: 'NDA?', answer: 'Yes.' };
    expect(diffPayload(live, stored)).toEqual([]);
    expect(diffPayload(stored, live)).toEqual([]);
    expect(diffPayload({ ...stored, id: HERO }, { ...stored, id: CTA })).toEqual([
      { path: ['id'], change: 'changed', before: HERO, after: CTA }
    ]);
  });
});
