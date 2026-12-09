import { describe, expect, it } from 'vitest';
import { previewItems, previewRuns } from './live-preview';

// Section ids are uuids; `n` makes a distinct, valid one.
const uid = (n: string) => `6f1c8a52-1111-4222-8333-94445555666${n}`;
const quote = (n: string, text = 'Ship small, ship often.') => ({
  id: uid(n),
  type: 'quote',
  hidden: false,
  data: { quote: text, attribution: null }
});

describe('previewItems', () => {
  it('keeps valid sections, drops hidden ones and turns invalid ones into notices', () => {
    const items = previewItems([
      quote('1'),
      { ...quote('2'), hidden: true },
      { id: uid('3'), type: 'quote', hidden: false, data: { quote: '' } },
      { id: 'd', type: 'hero', invalid: true, label: 'Hero', message: 'Headline is required' },
      { id: 'e', type: 'not_a_block', hidden: false, data: {} }
    ]);
    expect(items.map((item) => item.kind)).toEqual(['section', 'invalid', 'invalid', 'invalid']);
    expect(items[2]).toEqual({
      kind: 'invalid',
      id: 'd',
      label: 'Hero',
      message: 'Headline is required'
    });
    // The site's own check names the block and what failed, without the "section N" prefix.
    expect(items[1]).toMatchObject({ kind: 'invalid', id: uid('3'), label: 'Pull quote' });
    expect((items[1] as { message: string }).message).not.toMatch(/^section/);
  });

  it('caps the text of a notice the admin sent', () => {
    const [item] = previewItems([
      { id: 'x', type: 'hero', invalid: true, label: 'L'.repeat(200), message: 'M'.repeat(900) }
    ]);
    expect(item).toMatchObject({ kind: 'invalid' });
    expect((item as { label: string }).label).toHaveLength(80);
    expect((item as { message: string }).message).toHaveLength(300);
  });
});

describe('previewRuns', () => {
  it('groups consecutive sections and numbers them among the rendered ones', () => {
    const runs = previewRuns(
      previewItems([
        quote('1'),
        quote('2'),
        { id: uid('3'), type: 'hero', invalid: true, label: 'Hero', message: 'x' },
        quote('4')
      ])
    );
    expect(runs.map((run) => run.kind)).toEqual(['sections', 'invalid', 'sections']);
    expect(runs[0]).toMatchObject({ firstIndex: 0 });
    expect((runs[0] as { sections: unknown[] }).sections).toHaveLength(2);
    expect(runs[2]).toMatchObject({ firstIndex: 2 });
  });
});
