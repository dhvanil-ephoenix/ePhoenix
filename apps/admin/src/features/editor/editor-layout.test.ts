import { describe, expect, it } from 'vitest';
import { sidePanelTitle } from './editor-layout';

describe('sidePanelTitle', () => {
  it('names what the side panel holds', () => {
    expect(sidePanelTitle(['path', 'seo'])).toBe('Address and search');
    expect(sidePanelTitle(['slug', 'seo', 'sort'])).toBe('Address, search and listing');
    expect(sidePanelTitle(['seo'])).toBe('Search');
    expect(sidePanelTitle(['sort', 'published'])).toBe('Listing');
    expect(sidePanelTitle([])).toBe('Details');
  });
});
