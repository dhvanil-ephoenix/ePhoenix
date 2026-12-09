import { describe, expect, it } from 'vitest';
import { headingProps, itemTagOf } from './heading';

describe('headingProps', () => {
  it('keeps the scene default without a choice', () => {
    expect(headingProps(null, 'h2')).toEqual({ as: 'h2' });
    expect(headingProps({ headingTag: null, headingSize: null }, 'h1')).toEqual({ as: 'h1' });
  });

  it("uses the editor's tag and marks a chosen size", () => {
    expect(headingProps({ headingTag: 'h4' }, 'h2')).toEqual({ as: 'h4' });
    expect(headingProps({ headingSize: 'small' }, 'h2')).toEqual({
      as: 'h2',
      'data-heading-size': 'small'
    });
    expect(headingProps({ headingTag: 'p', headingSize: 'display' }, 'h1')).toEqual({
      as: 'p',
      'data-heading-size': 'display'
    });
  });
});

describe('itemTagOf', () => {
  it('is h3 unless the editor chose another tag', () => {
    expect(itemTagOf(undefined)).toBe('h3');
    expect(itemTagOf({ itemTag: null })).toBe('h3');
    expect(itemTagOf({ itemTag: 'h4' })).toBe('h4');
    expect(itemTagOf({}, 'h2')).toBe('h2');
  });
});
