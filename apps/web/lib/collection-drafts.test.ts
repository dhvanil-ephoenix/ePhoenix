import { describe, expect, it } from 'vitest';
import { overlayCollection } from './collection-drafts';

const faq = (id: string, question: string) => ({
  id,
  question,
  answer: 'A',
  sort: 0,
  published: true
});
const draft = (entity_key: string, payload: object, entity_type = 'faq') => ({
  entity_type,
  entity_key,
  payload
});

describe('overlayCollection', () => {
  const rows = [faq('a', 'Live A'), faq('b', 'Live B')];

  it('replaces a listed row with its draft', () => {
    const out = overlayCollection(
      'faq',
      rows,
      ['a', 'b'],
      [draft('b', { question: 'Draft B', answer: 'New' })]
    );
    expect(out.map((row) => row.question)).toEqual(['Live A', 'Draft B']);
    expect(out[1]?.id).toBe('b');
  });

  it('adds a new row the block asked for, in the requested order', () => {
    const out = overlayCollection(
      'faq',
      rows,
      ['c', 'a', 'b'],
      [draft('c', { question: 'New C', answer: 'x' })]
    );
    expect(out.map((row) => row.id)).toEqual(['c', 'a', 'b']);
  });

  it('adds a new row when the block shows all rows', () => {
    const out = overlayCollection(
      'faq',
      rows,
      [],
      [draft('c', { question: 'New C', answer: 'x' })]
    );
    expect(out.map((row) => row.id)).toEqual(['a', 'b', 'c']);
  });

  it('does not add a row the block did not ask for', () => {
    expect(
      overlayCollection('faq', rows, ['a'], [draft('c', { question: 'C', answer: 'x' })]).map(
        (r) => r.id
      )
    ).toEqual(['a', 'b']);
  });

  it('removes a row whose draft unpublishes it', () => {
    const out = overlayCollection(
      'faq',
      rows,
      [],
      [draft('a', { question: 'A', answer: 'x', published: false })]
    );
    expect(out.map((row) => row.id)).toEqual(['b']);
  });

  it('ignores invalid drafts and drafts of other collections', () => {
    const out = overlayCollection(
      'faq',
      rows,
      [],
      [draft('a', { question: '' }), draft('b', { question: 'Other', answer: 'x' }, 'testimonial')]
    );
    expect(out).toEqual(rows);
  });
});
