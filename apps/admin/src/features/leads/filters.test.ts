import { describe, expect, it } from 'vitest';
import { leadQuery, leadSearchFilter, parseLeadFilters, toCsv } from './filters';

describe('lead filters', () => {
  it('parses status, search and page', () => {
    expect(parseLeadFilters({ status: 'new', q: '  ann@example.com ', page: '3' })).toEqual({
      status: 'new',
      q: 'ann@example.com',
      page: 3
    });
    expect(parseLeadFilters({ status: 'nope', page: '-1' })).toEqual({
      status: null,
      q: '',
      page: 1
    });
  });

  it('strips characters that would change the PostgREST filter', () => {
    const { q } = parseLeadFilters({ q: 'a,b)(email.eq.x*' });
    expect(q).toBe('a b email.eq.x');
    expect(leadSearchFilter(q)).toBe(
      'full_name.ilike.*a b email.eq.x*,email.ilike.*a b email.eq.x*,company.ilike.*a b email.eq.x*'
    );
    expect(leadSearchFilter('')).toBeNull();
  });

  it('builds query strings', () => {
    expect(leadQuery({ status: 'spam', q: 'x', page: 2 })).toBe('?status=spam&q=x&page=2');
    expect(leadQuery({})).toBe('');
  });
});

describe('toCsv', () => {
  it('quotes cells, escapes quotes and defuses formulas', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['=SUM(A1)', 'say "hi"'],
          [null, 3],
          ['-1', '@x']
        ]
      )
    ).toBe(`"a","b"\r\n"'=SUM(A1)","say ""hi"""\r\n"","3"\r\n"'-1","'@x"\r\n`);
  });
});
