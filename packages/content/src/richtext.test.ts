import { describe, expect, it } from 'vitest';
import { emptyRichText, isRichTextEmpty, richTextSchema, richTextToPlain } from './richtext';

const text = (t: string, format = 0) => ({ type: 'text', text: t, format, version: 1 });
const p = (...children: unknown[]) => ({ type: 'paragraph', version: 1, children });
const doc = (...children: unknown[]) => ({ root: { type: 'root', version: 1, children } });

const cell = (children: unknown[], headerState = 0, extra: object = {}) => ({
  type: 'tablecell',
  headerState,
  colSpan: 1,
  rowSpan: 1,
  version: 1,
  children,
  ...extra
});
const row = (cells: unknown[]) => ({ type: 'tablerow', version: 1, children: cells });
const table = (cells: unknown[]) => ({ type: 'table', version: 1, children: [row(cells)] });

const sample = doc(
  { type: 'heading', tag: 'h2', version: 1, children: [text('Why it works')] },
  p(text('We '), text('ship', 1), text(' fast. '), {
    type: 'link',
    url: '/contact',
    version: 1,
    children: [text('Talk to us')]
  }),
  {
    type: 'list',
    listType: 'bullet',
    tag: 'ul',
    version: 1,
    children: [
      { type: 'listitem', value: 1, version: 1, children: [text('One')] },
      {
        type: 'listitem',
        value: 2,
        version: 1,
        children: [
          text('Two'),
          {
            type: 'list',
            listType: 'number',
            version: 1,
            children: [{ type: 'listitem', children: [text('Nested')] }]
          }
        ]
      }
    ]
  },
  { type: 'quote', version: 1, children: [text('Calm and exact.', 2)] }
);

describe('richTextSchema', () => {
  it('accepts the supported nodes', () => {
    expect(richTextSchema.safeParse(sample).success).toBe(true);
    expect(richTextSchema.safeParse(emptyRichText()).success).toBe(true);
  });

  it('accepts h5 and h6, the other text formats, a rule and a table', () => {
    const rich = doc(
      { type: 'heading', tag: 'h5', version: 1, children: [text('Five')] },
      { type: 'heading', tag: 'h6', version: 1, children: [text('Six')] },
      p(text('old', 4), text('H', 0), text('2', 32), text('O x', 0), text('2', 64)),
      { type: 'horizontalrule', version: 1 },
      {
        type: 'table',
        version: 1,
        colWidths: [120, 120],
        children: [
          row([cell([p(text('Plan'))], 1), cell([p(text('Price'))], 1)]),
          row([cell([p(text('Basic'))], 2), cell([p(text('$10', 1))])])
        ]
      }
    );
    expect(richTextSchema.safeParse(rich).success).toBe(true);
    expect(richTextToPlain(rich)).toBe('Five Six oldH2O x2 Plan Price Basic $10');
  });

  it.each([
    ['an h1', doc({ type: 'heading', tag: 'h1', children: [] })],
    ['an image node', doc({ type: 'image', src: '/x.png' })],
    ['a javascript: link', doc(p({ type: 'link', url: 'javascript:alert(1)', children: [] }))],
    ['an http link', doc(p({ type: 'link', url: 'http://x.com', children: [] }))],
    ['underlined text', doc(p(text('u', 8)))],
    ['highlighted text', doc(p(text('h', 128)))],
    [
      'a table cell with a colour',
      doc(table([cell([p(text('x'))], 0, { backgroundColor: '#f00' })]))
    ],
    [
      'a list in a table cell',
      doc(table([cell([{ type: 'list', listType: 'bullet', children: [] }])]))
    ],
    ['a nested table', doc(table([cell([table([cell([p(text('x'))])]) as never])]))],
    ['a header state out of range', doc(table([cell([p(text('x'))], 4)]))],
    ['a row of 13 cells', doc(table(Array.from({ length: 13 }, () => cell([p(text('x'))]))))],
    [
      'a table of 51 rows',
      doc({
        type: 'table',
        children: Array.from({ length: 51 }, () => row([cell([p(text('x'))])]))
      })
    ],
    ['inline styles', doc(p({ ...text('x'), style: 'color:red' }))],
    ['a linebreak', doc(p({ type: 'linebreak', version: 1 }))],
    ['a check list', doc({ type: 'list', listType: 'check', children: [] })],
    ['a missing root', { children: [] }]
  ])('refuses %s', (_, value) => {
    expect(richTextSchema.safeParse(value).success).toBe(false);
  });
});

describe('richTextToPlain', () => {
  it('flattens blocks and keeps inline runs together', () => {
    expect(richTextToPlain(sample)).toBe(
      'Why it works We ship fast. Talk to us One Two Nested Calm and exact.'
    );
  });

  it('truncates on a word boundary', () => {
    expect(richTextToPlain(sample, 20)).toBe('Why it works We…');
  });

  it('tolerates empty and invalid input', () => {
    expect(richTextToPlain(null)).toBe('');
    expect(richTextToPlain({})).toBe('');
    expect(isRichTextEmpty(emptyRichText())).toBe(true);
    expect(isRichTextEmpty(sample)).toBe(false);
  });
});
