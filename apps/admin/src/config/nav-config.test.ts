import { describe, expect, it } from 'vitest';
import { createItems, createItemsFor, navGroups, navGroupsFor, navLinks } from './nav-config';

const urls = (role: 'owner' | 'editor') => navLinks(navGroupsFor(role)).map((item) => item.url);

describe('navGroupsFor', () => {
  it('shows Users & roles to owners only', () => {
    expect(urls('owner')).toContain('/dashboard/users');
    expect(urls('editor')).not.toContain('/dashboard/users');
  });

  it('shows the content screens to every admin', () => {
    for (const role of ['owner', 'editor'] as const) {
      expect(urls(role)).toEqual(
        expect.arrayContaining([
          '/dashboard/settings',
          '/dashboard/navigation',
          '/dashboard/footer',
          '/dashboard/media',
          '/dashboard/publishing',
          '/dashboard/pages',
          '/dashboard/content/faq'
        ])
      );
    }
  });

  it('drops a group whose items are all hidden, and a folder whose children are', () => {
    expect(
      navGroupsFor('editor', [
        { label: 'Owners', items: [{ title: 'Users', url: '/u', roles: ['owner'] }] }
      ])
    ).toEqual([]);
    expect(
      navGroupsFor('editor', [
        {
          label: 'Mixed',
          items: [
            { title: 'Open', url: '/o' },
            { title: 'Folder', url: '#', items: [{ title: 'Users', url: '/u', roles: ['owner'] }] }
          ]
        }
      ])[0]?.items.map((item) => item.title)
    ).toEqual(['Open']);
  });
});

describe('the navigation', () => {
  const links = navLinks(navGroups);

  it('gives every item its own icon', () => {
    const icons = navGroups.flatMap((g) => g.items.flatMap((i) => [i, ...(i.items ?? [])]));
    const used = icons.map((item) => item.icon);
    expect(used.every(Boolean)).toBe(true);
    expect(new Set(used).size).toBe(used.length);
  });

  it('gives every shortcut to one place, each g then a letter', () => {
    const shortcuts = links.flatMap((item) => (item.shortcut ? [item.shortcut.join(' ')] : []));
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
    for (const keys of shortcuts) expect(keys).toMatch(/^g [a-z]$/);
  });

  it('folds the small collections into Library', () => {
    const content = navGroups.find((group) => group.label === 'Content');
    const library = content?.items.find((item) => item.title === 'Library');
    expect(library?.items?.map((item) => item.title)).toEqual(
      expect.arrayContaining(['Testimonials', 'FAQs', 'Clients', 'Team', 'Section templates'])
    );
    // 17 in view, from 26 links.
    expect(navGroups.flatMap((g) => g.items).length).toBeLessThanOrEqual(17);
  });

  it('keeps Account out of the navigation (it is in the user menu)', () => {
    expect(links.map((item) => item.url)).not.toContain('/dashboard/account');
  });

  it('offers every "New…" entry to editors too', () => {
    expect(createItemsFor('editor')).toEqual(createItems);
  });
});
