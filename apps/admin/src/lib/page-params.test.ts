import { describe, expect, it } from 'vitest';
import { likePattern, pageParam, queryParam } from './page-params';

describe('page params', () => {
  it.each([
    [undefined, 1],
    ['3', 3],
    ['0', 1],
    ['-2', 1],
    ['abc', 1],
    [['4', '5'], 4],
    ['999999', 10000]
  ] as const)('pageParam(%j) = %d', (value, out) => {
    expect(pageParam(value as string | string[] | undefined)).toBe(out);
  });

  it('trims and caps the query', () => {
    expect(queryParam('  logo  ')).toBe('logo');
    expect(queryParam('x'.repeat(200))).toHaveLength(100);
  });

  it('escapes ILIKE wildcards', () => {
    expect(likePattern('50%_off\\')).toBe('%50\\%\\_off\\\\%');
  });
});
