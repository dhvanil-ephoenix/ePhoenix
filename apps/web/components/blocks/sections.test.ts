import { describe, expect, it, vi } from 'vitest';
import { heroData, ids, section } from '@/test/fixtures';
import { headingIdFor, isMainlyFaq, renderableSections, sectionMediaIds } from './sections';

const quote = (id: string, hidden = false) => ({
  id,
  type: 'quote',
  hidden,
  data: { quote: 'Q', attribution: null }
});
const faq = (id: string) => ({
  id,
  type: 'faq',
  hidden: false,
  data: { heading: null, intro: null, faqIds: [ids.faq1] }
});

describe('renderableSections', () => {
  it('keeps valid sections in order', () => {
    const out = renderableSections([quote(ids.s1), quote(ids.s2)], () => {});
    expect(out.map((s) => s.id)).toEqual([ids.s1, ids.s2]);
  });

  it('drops hidden sections without logging', () => {
    const log = vi.fn<(reason: string, detail: string) => void>();
    expect(renderableSections([quote(ids.s1, true)], log)).toEqual([]);
    expect(log).not.toHaveBeenCalled();
  });

  it('logs and drops unknown block types', () => {
    const log = vi.fn<(reason: string, detail: string) => void>();
    const out = renderableSections(
      [{ id: ids.s1, type: 'carousel', hidden: false, data: {} }, quote(ids.s2)],
      log
    );
    expect(out.map((s) => s.id)).toEqual([ids.s2]);
    expect(log).toHaveBeenCalledWith('unknown', expect.stringContaining('carousel'));
  });

  it('logs and drops invalid block data instead of crashing', () => {
    const log = vi.fn<(reason: string, detail: string) => void>();
    const bad = {
      id: ids.s1,
      type: 'hero',
      hidden: false,
      data: { ...heroData, highlight: 'not in headline' }
    };
    const unsafe = {
      id: ids.s2,
      type: 'cta_banner',
      hidden: false,
      data: {
        heading: 'H',
        text: null,
        cta: { label: 'x', href: 'javascript:alert(1)' },
        secondary: null
      }
    };
    expect(renderableSections([bad, unsafe, null, 'junk'], log)).toEqual([]);
    expect(log.mock.calls.map(([reason]) => reason)).toEqual([
      'invalid',
      'invalid',
      'unknown',
      'unknown'
    ]);
  });
});

describe('sectionMediaIds', () => {
  it('collects hero, card and text-media images', () => {
    const sections = renderableSections(
      [
        { id: ids.s1, type: 'hero', hidden: false, data: heroData },
        {
          id: ids.s2,
          type: 'cards',
          hidden: false,
          data: {
            eyebrow: null,
            heading: 'Cards',
            intro: null,
            variant: 'feature',
            columns: 3,
            items: [
              { title: 'A', text: 'a', href: null, image: ids.img2 },
              { title: 'B', text: 'b', href: null, image: null }
            ]
          }
        }
      ],
      () => {}
    );
    expect(sectionMediaIds(sections)).toEqual([ids.img, ids.img2]);
  });

  it('collects tech stack group icons', () => {
    const sections = renderableSections(
      [
        {
          id: ids.s1,
          type: 'tech_stack',
          hidden: false,
          data: {
            heading: 'Our stack',
            groups: [
              { name: 'Cloud', icon: ids.img, summary: null, tools: ['AWS'] },
              { name: 'Data', icon: null, summary: null, tools: ['PostgreSQL'] }
            ]
          }
        }
      ],
      () => {}
    );
    expect(sectionMediaIds(sections)).toEqual([ids.img]);
  });

  it('collects tab photos and icons', () => {
    const body = { root: { type: 'root', children: [] } };
    const sections = renderableSections(
      [
        {
          id: ids.s1,
          type: 'tabs',
          hidden: false,
          data: {
            eyebrow: null,
            heading: 'What we do',
            intro: null,
            items: [
              { label: 'A', title: null, body, image: ids.img, icon: ids.img2 },
              { label: 'B', title: null, body, image: null, icon: null }
            ],
            design: { layout: 'stack' }
          }
        }
      ],
      () => {}
    );
    expect(sectionMediaIds(sections)).toEqual([ids.img, ids.img2]);
  });
});

describe('headingIdFor', () => {
  it('builds a DOM-safe id', () => {
    expect(headingIdFor(section('quote', {}, { id: ids.s1 }), 0)).toBe(`s-${ids.s1}`);
    expect(headingIdFor({ id: '"><script>' } as never, 3)).toBe('s-script');
    expect(headingIdFor({ id: '' } as never, 3)).toBe('s-3');
  });
});

describe('isMainlyFaq', () => {
  const sections = (list: object[]) => renderableSections(list, () => {});
  it('is true when FAQ blocks are at least half the page', () => {
    expect(isMainlyFaq(sections([faq(ids.s1), quote(ids.s2)]))).toBe(true);
  });
  it('is false otherwise', () => {
    expect(isMainlyFaq(sections([faq(ids.s1), quote(ids.s2), quote(ids.s3)]))).toBe(false);
    expect(isMainlyFaq([])).toBe(false);
  });
});

describe('Phase 3 blocks (local mirrors)', () => {
  it('accepts collection_grid and case_studies', () => {
    const out = renderableSections(
      [
        {
          id: ids.s1,
          type: 'collection_grid',
          hidden: false,
          data: {
            heading: null,
            intro: null,
            collection: 'services',
            groupByCategory: true,
            limit: null
          }
        },
        {
          id: ids.s2,
          type: 'case_studies',
          hidden: false,
          data: { heading: 'Work', intro: null, caseStudyIds: [], limit: 3 }
        }
      ],
      () => {}
    );
    expect(out.map((s) => s.type)).toEqual(['collection_grid', 'case_studies']);
  });

  it('rejects an unknown collection and an out-of-range limit', () => {
    const log = vi.fn<(reason: string, detail: string) => void>();
    renderableSections(
      [
        {
          id: ids.s1,
          type: 'collection_grid',
          hidden: false,
          data: { collection: 'users', groupByCategory: false, limit: null }
        },
        { id: ids.s2, type: 'case_studies', hidden: false, data: { caseStudyIds: [], limit: 50 } }
      ],
      log
    );
    expect(log.mock.calls.map(([reason]) => reason)).toEqual(['invalid', 'invalid']);
  });
});
