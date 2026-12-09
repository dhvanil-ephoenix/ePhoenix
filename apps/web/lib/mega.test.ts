import { describe, expect, it } from 'vitest';
import { buildMegaMenus, withCatalogMenus } from './mega';

const photo = { src: 'https://cdn/p.webp', width: 800, height: 600, alt: '' };

describe('buildMegaMenus', () => {
  const nav = {
    cta: null,
    items: [
      { label: 'About', href: '/about' },
      {
        label: 'Services',
        href: '/services',
        groups: [
          {
            title: 'Cloud & DevOps',
            links: [
              { label: 'AWS', href: '/services/aws' },
              { label: 'DataOps', href: '/services/dataops' }
            ]
          },
          { title: 'Unknown group', href: '/somewhere', links: [{ label: 'X', href: '/x' }] }
        ]
      },
      {
        label: 'Industries',
        href: '/industries',
        groups: [{ title: 'Industries', links: [{ label: 'Health', href: '/industries/health' }] }]
      }
    ]
  } as never;

  const menus = buildMegaMenus({
    nav,
    pages: new Map([
      ['/services/aws', { text: 'AWS work.', imageId: null }],
      ['/services/dataops', { text: 'Data pipelines.', imageId: 'm1' }],
      ['/industries/health', { text: 'Care.', imageId: 'm1' }]
    ]),
    groups: new Map([['cloud & devops', { href: '/services#cloud-devops', text: 'Cloud work.' }]]),
    media: { m1: photo }
  });

  it('builds a menu only for items with groups, grouped or flat by their count', () => {
    expect(Object.keys(menus.menus)).toEqual(['Services', 'Industries']);
    expect(menus.menus['Services']?.kind).toBe('grouped');
    expect(menus.menus['Industries']?.kind).toBe('flat');
  });

  it('adds each linked page its summary and photo, and each group its description and anchor', () => {
    const [cloud, unknown] = menus.menus['Services']?.groups ?? [];
    expect(cloud).toMatchObject({
      title: 'Cloud & DevOps',
      href: '/services#cloud-devops',
      text: 'Cloud work.',
      image: photo
    });
    expect(cloud?.links[0]).toEqual({
      label: 'AWS',
      href: '/services/aws',
      text: 'AWS work.',
      image: null
    });
    expect(cloud?.links[1]?.image).toBe(photo);
    // A group the catalog does not know keeps its own link and has no description.
    expect(unknown).toMatchObject({ href: '/somewhere', text: null, image: null });
  });
});

describe('withCatalogMenus', () => {
  const typed = {
    cta: null,
    items: [
      { label: 'About', href: '/about' },
      {
        label: 'Services',
        href: '/services',
        groups: [{ title: 'Typed group', links: [{ label: 'Missing', href: '/services/missing' }] }]
      },
      {
        label: 'Industries',
        href: '/industries/',
        groups: [{ title: 'Industries', links: [{ label: 'Gone', href: '/industries/gone' }] }]
      },
      {
        label: 'Company',
        href: '/company',
        groups: [{ title: 'Company', links: [{ label: 'Team', href: '/team' }] }]
      }
    ]
  } as never;

  const catalog = {
    servicesPath: '/services',
    industriesPath: '/industries',
    services: [
      {
        title: 'Cloud',
        href: '/services#cloud',
        links: [{ label: 'AWS', href: '/services/aws' }]
      },
      { title: 'Empty category', links: [] }
    ],
    industries: [{ label: 'Fintech', href: '/industries/fintech' }]
  };

  it('replaces the typed Services and Industries links with the published pages', () => {
    const nav = withCatalogMenus(typed, catalog)!;
    const [about, services, industries, company] = nav.items;
    expect(about).toEqual({ label: 'About', href: '/about' });
    expect(services?.groups).toEqual([
      { title: 'Cloud', href: '/services#cloud', links: [{ label: 'AWS', href: '/services/aws' }] }
    ]);
    expect(industries?.groups).toEqual([
      {
        title: 'Industries',
        href: '/industries/',
        links: [{ label: 'Fintech', href: '/industries/fintech' }]
      }
    ]);
    // An item that is not a catalog index keeps what was typed for it.
    expect(company?.groups?.[0]?.links).toEqual([{ label: 'Team', href: '/team' }]);
  });

  it('leaves a plain link when nothing is published, so no menu points at a missing page', () => {
    const nav = withCatalogMenus(typed, { ...catalog, services: [], industries: [] })!;
    expect(nav.items[1]?.groups).toBeUndefined();
    expect(nav.items[2]?.groups).toBeUndefined();
    const menus = buildMegaMenus({ nav, pages: new Map(), groups: new Map(), media: {} });
    expect(Object.keys(menus.menus)).toEqual(['Company']);
  });

  it('keeps within the header limits (8 groups, 20 links each)', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      label: `S${i}`,
      href: `/services/s${i}`
    }));
    const nav = withCatalogMenus(typed, {
      ...catalog,
      services: Array.from({ length: 10 }, (_, i) => ({ title: `C${i}`, links: many })),
      industries: many
    })!;
    expect(nav.items[1]?.groups).toHaveLength(8);
    expect(nav.items[1]?.groups?.[0]?.links).toHaveLength(20);
    expect(nav.items[2]?.groups?.[0]?.links).toHaveLength(20);
  });

  it('passes no nav through', () => {
    expect(withCatalogMenus(null, catalog)).toBeNull();
  });
});
