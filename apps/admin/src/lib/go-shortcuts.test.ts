import { describe, expect, it } from 'vitest';
import { navGroupsFor, navLinks } from '@/config/nav-config';
import { goTarget } from './go-shortcuts';

describe('goTarget', () => {
  const owner = navLinks(navGroupsFor('owner'));
  const editor = navLinks(navGroupsFor('editor'));

  it('goes where the navigation says', () => {
    expect(goTarget('g', 'o', owner)).toBe('/dashboard/overview');
    expect(goTarget('g', 'P', owner)).toBe('/dashboard/pages');
    expect(goTarget('G', 'l', owner)).toBe('/dashboard/leads');
  });

  it('ignores other keys, and links the role cannot see', () => {
    expect(goTarget('g', 'z', owner)).toBeNull();
    expect(goTarget('d', 'd', owner)).toBeNull();
    expect(goTarget('g', 'u', owner)).toBe('/dashboard/users');
    expect(goTarget('g', 'u', editor)).toBeNull();
  });
});
