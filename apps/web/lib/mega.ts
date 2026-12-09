import type { HeaderNav, NavGroup, NavLink } from '@ephoenix/content';
import type { MediaImage, MediaLookup } from './media';

/*
  The desktop mega menus' content. The header_nav global gives the items and their order (editable
  in the admin). The Services and Industries menus are built from the published catalog
  (withCatalogMenus): only pages that exist, so a menu never links to a missing page. The catalog
  also adds each linked page's photo and summary, and each group's description. Pure, so the unit
  tests run it directly.
*/

/** The most groups an item and links a group holds (navItemSchema, navGroupSchema). */
const MAX_GROUPS = 8;
const MAX_LINKS = 20;

/** What the published catalog puts in the header's Services and Industries menus. */
export interface CatalogMenus {
  /** The services index's path (/services): the item linking there gets the services. */
  servicesPath: string;
  /** The published services by category, in order: one group per category. */
  services: readonly NavGroup[];
  /** The industries index's path (/industries). */
  industriesPath: string;
  /** The published industries, in order. */
  industries: readonly NavLink[];
}

const samePath = (a: string | undefined, b: string) =>
  a !== undefined && a.replace(/\/+$/, '').toLowerCase() === b.replace(/\/+$/, '').toLowerCase();

/**
 * The header nav with its Services and Industries menus taken from the published catalog instead
 * of the links typed into header_nav: the item that links to the services index gets the
 * services by category, the one that links to the industries index the industries (one group
 * under the item's own label). With nothing published, the item is a plain link. Other items keep
 * the groups typed for them.
 */
export function withCatalogMenus(nav: HeaderNav | null, catalog: CatalogMenus): HeaderNav | null {
  if (!nav) return nav;
  const items = nav.items.map((item) => {
    if (samePath(item.href, catalog.servicesPath)) {
      const groups = catalog.services
        .filter((group) => group.links.length)
        .slice(0, MAX_GROUPS)
        .map((group) => ({ ...group, links: group.links.slice(0, MAX_LINKS) }));
      return { ...item, groups: groups.length ? groups : undefined };
    }
    if (samePath(item.href, catalog.industriesPath)) {
      const links = catalog.industries.slice(0, MAX_LINKS);
      return {
        ...item,
        groups: links.length ? [{ title: item.label, href: item.href, links }] : undefined
      };
    }
    return item;
  });
  return { ...nav, items };
}

export interface MegaLink {
  label: string;
  href: string;
  text: string | null;
  image: MediaImage | null;
}

export interface MegaGroup {
  title: string;
  href: string;
  text: string | null;
  /** The group's photo: its first linked page's. */
  image: MediaImage | null;
  links: MegaLink[];
}

/** One item's menu: several titled groups (Services), or one flat list (Industries). */
export interface MegaMenu {
  kind: 'grouped' | 'flat';
  groups: MegaGroup[];
}

export interface MegaMenus {
  /** By the item's label. */
  menus: Record<string, MegaMenu>;
}

/** What the catalog knows about a linked page, by its path. */
export interface PageFacts {
  text: string | null;
  imageId: string | null;
}

/** What the catalog knows about a group, by its title. */
export interface GroupFacts {
  href: string | null;
  text: string | null;
}

export function buildMegaMenus({
  nav,
  pages,
  groups,
  media
}: {
  nav: HeaderNav | null;
  pages: ReadonlyMap<string, PageFacts>;
  groups: ReadonlyMap<string, GroupFacts>;
  media: MediaLookup;
}): MegaMenus {
  const imageOf = (id: string | null | undefined) => (id ? (media[id] ?? null) : null);
  const menus: Record<string, MegaMenu> = {};
  for (const item of nav?.items ?? []) {
    const navGroups = item.groups ?? [];
    if (!navGroups.length) continue;
    const built = navGroups.map((group): MegaGroup => {
      const links = group.links.map((link): MegaLink => {
        const facts = pages.get(link.href);
        return {
          label: link.label,
          href: link.href,
          text: facts?.text ?? null,
          image: imageOf(facts?.imageId)
        };
      });
      const known = groups.get(group.title.trim().toLowerCase());
      return {
        title: group.title,
        href: group.href ?? known?.href ?? item.href ?? links[0]?.href ?? '/',
        text: known?.text ?? null,
        image: links.find((link) => link.image)?.image ?? null,
        links
      };
    });
    menus[item.label] = { kind: built.length > 1 ? 'grouped' : 'flat', groups: built };
  }
  return { menus };
}
