import { describe, expect, it } from 'vitest';
import { sheetGroups, type SheetSection } from './sheets';

const s = (type: string, data: object = {}) =>
  ({ id: type, type, hidden: false, data }) as SheetSection;

describe('sheetGroups', () => {
  it('puts each section on its own sheet, alternating tones, the hero on the ground', () => {
    const groups = sheetGroups([
      s('hero'),
      s('collection_grid', { collection: 'services' }),
      s('faq'),
      s('lead_form')
    ]);
    expect(groups).toEqual([
      { kind: 'bare', index: 0 },
      { kind: 'sheet', tone: 'a', indexes: [1] },
      { kind: 'sheet', tone: 'b', indexes: [2] },
      { kind: 'sheet', tone: 'a', indexes: [3] }
    ]);
  });

  it('keeps the case-study sheet on the ground and continues the tones around it', () => {
    const groups = sheetGroups([
      s('testimonials'),
      s('collection_grid', { collection: 'case_studies' }),
      s('case_studies'),
      s('faq')
    ]);
    expect(groups).toEqual([
      { kind: 'sheet', tone: 'a', indexes: [0] },
      { kind: 'bare', index: 1 },
      { kind: 'bare', index: 2 },
      { kind: 'sheet', tone: 'b', indexes: [3] }
    ]);
  });

  it('joins figures without a heading, runs of notes and consecutive quotes to the sheet before', () => {
    const groups = sheetGroups([
      s('cards'),
      s('stats', { heading: null }),
      s('text_media'),
      s('text_media'),
      s('text_media'),
      s('quote'),
      s('quote'),
      s('stats', { heading: 'Numbers' })
    ]);
    expect(groups).toEqual([
      { kind: 'sheet', tone: 'a', indexes: [0, 1] },
      { kind: 'sheet', tone: 'b', indexes: [2, 3, 4] },
      { kind: 'sheet', tone: 'a', indexes: [5, 6] },
      { kind: 'sheet', tone: 'b', indexes: [7] }
    ]);
  });

  it('never joins across the ground', () => {
    const groups = sheetGroups([s('hero'), s('stats', { heading: null })]);
    expect(groups).toEqual([
      { kind: 'bare', index: 0 },
      { kind: 'sheet', tone: 'a', indexes: [1] }
    ]);
  });

  it('keeps a chosen tone on its own sheet and alternates on from it', () => {
    const tone = (t: string) => ({ design: { tone: t } });
    const groups = sheetGroups([
      s('cards'),
      s('faq', tone('dark')),
      s('stats'),
      s('lead_form'),
      s('process', tone('light')),
      s('quote', tone('tint')),
      s('quote')
    ]);
    expect(groups).toEqual([
      { kind: 'sheet', tone: 'a', indexes: [0] },
      { kind: 'sheet', tone: 'dark', indexes: [1, 2] },
      { kind: 'sheet', tone: 'a', indexes: [3] },
      { kind: 'sheet', tone: 'a', indexes: [4] },
      { kind: 'sheet', tone: 'b', indexes: [5, 6] }
    ]);
  });

  it('puts the jump-nav on the ground', () => {
    expect(sheetGroups([s('jump_nav'), s('faq')])).toEqual([
      { kind: 'bare', index: 0 },
      { kind: 'sheet', tone: 'a', indexes: [1] }
    ]);
  });

  it('joins an aside call to action to the sheet before it, and sets case-study carousels on a sheet', () => {
    const aside = { design: { layout: 'aside' } };
    expect(
      sheetGroups([
        s('cards'),
        s('cta_banner', aside),
        s('case_studies', { design: { layout: 'carousel' } }),
        s('hero'),
        s('cta_banner', aside)
      ])
    ).toEqual([
      { kind: 'sheet', tone: 'a', indexes: [0, 1] },
      { kind: 'sheet', tone: 'b', indexes: [2] },
      { kind: 'bare', index: 3 },
      { kind: 'sheet', tone: 'a', indexes: [4] }
    ]);
  });
});
