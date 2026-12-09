import { describe, expect, it } from 'vitest';
import { pastEnd } from './page-range';

describe('pastEnd', () => {
  it('reads the total from a PGRST103 past-the-end error', () => {
    expect(
      pastEnd({
        code: 'PGRST103',
        details: 'An offset of 500 was requested, but there are only 136 rows.'
      })
    ).toEqual({ total: 136 });
  });

  it('treats a PGRST103 without a row count as an empty list', () => {
    expect(
      pastEnd({ code: 'PGRST103', details: 'Limit should be greater than or equal to zero.' })
    ).toEqual({
      total: 0
    });
  });

  it('ignores every other error', () => {
    expect(pastEnd(null)).toBeNull();
    expect(pastEnd({ code: '42501', details: 'only 3 rows' })).toBeNull();
    expect(pastEnd('PGRST103')).toBeNull();
  });
});
