import { describe, expect, it } from 'vitest';
import { addRecent, parseRecent, RECENT_LIMIT } from './recent';

const entry = (n: number) => ({ url: `/dashboard/pages/${n}`, title: `Page ${n}` });

describe('addRecent', () => {
  it('puts the newest first and keeps one copy of each record', () => {
    const list = addRecent(addRecent(addRecent([], entry(1)), entry(2)), entry(1));
    expect(list.map((item) => item.title)).toEqual(['Page 1', 'Page 2']);
  });

  it('keeps the last eight', () => {
    let list = addRecent([], entry(0));
    for (let n = 1; n < 12; n++) list = addRecent(list, entry(n));
    expect(list).toHaveLength(RECENT_LIMIT);
    expect(list[0]?.title).toBe('Page 11');
  });

  it('updates the title of a record opened again', () => {
    const list = addRecent([entry(1)], { url: entry(1).url, title: 'Renamed' });
    expect(list).toEqual([{ url: entry(1).url, title: 'Renamed' }]);
  });
});

describe('parseRecent', () => {
  it('reads what was stored, dropping anything else', () => {
    const raw = JSON.stringify([entry(1), { url: 'https://elsewhere.test', title: 'x' }, 3, null]);
    expect(parseRecent(raw)).toEqual([entry(1)]);
    expect(parseRecent('not json')).toEqual([]);
    expect(parseRecent(null)).toEqual([]);
  });
});
