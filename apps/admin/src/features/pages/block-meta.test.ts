import { BLOCK_TYPES, ELEMENT_TYPES } from '@ephoenix/content';
import { describe, expect, it } from 'vitest';
import { BLOCK_CATEGORIES, BLOCK_META, ELEMENT_META, sectionSummary } from './block-meta';

describe('block meta', () => {
  it('covers every block type and element type, in a known category', () => {
    for (const type of BLOCK_TYPES) {
      expect(BLOCK_META[type]).toBeDefined();
      expect(BLOCK_CATEGORIES).toContain(BLOCK_META[type].category);
      expect(BLOCK_META[type].description.length).toBeGreaterThan(10);
    }
    expect(Object.keys(BLOCK_META).toSorted()).toEqual([...BLOCK_TYPES].toSorted());
    expect(Object.keys(ELEMENT_META).toSorted()).toEqual([...ELEMENT_TYPES].toSorted());
  });

  it('every category has blocks', () => {
    for (const category of BLOCK_CATEGORIES)
      expect(BLOCK_TYPES.filter((type) => BLOCK_META[type].category === category)).not.toEqual([]);
  });
});

describe('sectionSummary', () => {
  it('prefers a headline, then other text fields', () => {
    expect(sectionSummary('hero', { eyebrow: 'Hello', headline: '  Build   faster ' })).toBe(
      'Build faster'
    );
    expect(sectionSummary('hero', { eyebrow: 'Hello', headline: '' })).toBe('Hello');
    expect(sectionSummary('quote', { quote: 'Ship it.' })).toBe('Ship it.');
    expect(sectionSummary('quote', { quote: '' })).toBeNull();
    expect(sectionSummary('quote', null)).toBeNull();
  });
});
