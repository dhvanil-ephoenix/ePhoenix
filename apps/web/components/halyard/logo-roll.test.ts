import { describe, expect, it } from 'vitest';
import { colouredSlices, logoSlices } from './logo-roll';

/** Columns from a picture string: '#' ink, '.' gap. */
const cols = (picture: string) => [...picture].map((c) => c === '#');

describe('logoSlices', () => {
  it('cuts the logo at the middle of each gap between glyphs', () => {
    // 100 columns: glyphs at 0–19, 30–59 and 70–99.
    const ink = cols(
      '#'.repeat(20) + '.'.repeat(10) + '#'.repeat(30) + '.'.repeat(10) + '#'.repeat(30)
    );
    expect(logoSlices(ink)).toEqual([
      [0, 25],
      [25, 65],
      [65, 100]
    ]);
  });

  it('folds slivers (an i dot, a stray pixel) into the glyph beside them', () => {
    const ink = cols('#'.repeat(40) + '..' + '#' + '..' + '#'.repeat(55));
    expect(logoSlices(ink)).toEqual([
      [0, 44],
      [44, 100]
    ]);
  });

  it('is one slice when there is no gap, and at most `max` slices', () => {
    expect(logoSlices(cols('#'.repeat(50)))).toEqual([[0, 100]]);
    expect(logoSlices([])).toEqual([[0, 100]]);
    const many = cols(('#'.repeat(5) + '.').repeat(20));
    expect(logoSlices(many, { max: 6 })).toHaveLength(6);
  });
});

describe('colouredSlices', () => {
  it('marks the slices whose inked columns are mostly coloured', () => {
    const ink = cols('#'.repeat(20) + '.'.repeat(10) + '#'.repeat(20));
    const colour = cols('.'.repeat(30) + '#'.repeat(20));
    const slices = logoSlices(ink);
    expect(colouredSlices(slices, ink, colour)).toEqual([false, true]);
  });
});
