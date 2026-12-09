import type { AdminRole } from '@ephoenix/db';
import type { CreateItem, NavGroup, NavItem } from '@/types';

/**
 * The sidebar, the command menu and the breadcrumbs read this. Each group has a heading; an
 * item with `items` folds its children under it (Library); `roles` limits who sees an item (the
 * page checks the role too); `shortcut` is a two-key sequence, `g` then a letter.
 */
export const navGroups: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { title: 'Overview', url: '/dashboard/overview', icon: 'dashboard', shortcut: ['g', 'o'] },
      {
        title: 'Leads',
        url: '/dashboard/leads',
        icon: 'inbox',
        shortcut: ['g', 'l'],
        count: 'leads'
      },
      {
        title: 'Publishing',
        url: '/dashboard/publishing',
        icon: 'send',
        shortcut: ['g', 'q'],
        count: 'drafts'
      },
      { title: 'Changes', url: '/dashboard/changes', icon: 'history', shortcut: ['g', 'c'] }
    ]
  },
  {
    label: 'Content',
    items: [
      { title: 'Pages', url: '/dashboard/pages', icon: 'page', shortcut: ['g', 'p'] },
      { title: 'Blog posts', url: '/dashboard/catalog/post', icon: 'post', shortcut: ['g', 'b'] },
      { title: 'Case studies', url: '/dashboard/catalog/case_study', icon: 'badgeCheck' },
      { title: 'Services', url: '/dashboard/catalog/service', icon: 'product' },
      { title: 'Industries', url: '/dashboard/catalog/industry', icon: 'industry' },
      {
        title: 'Library',
        url: '#',
        icon: 'library',
        items: [
          { title: 'Testimonials', url: '/dashboard/content/testimonial', icon: 'quote' },
          { title: 'FAQs', url: '/dashboard/content/faq', icon: 'help' },
          { title: 'Clients', url: '/dashboard/content/client', icon: 'clients' },
          { title: 'Stats', url: '/dashboard/content/stat', icon: 'trendingUp' },
          { title: 'Team', url: '/dashboard/content/team_member', icon: 'teams' },
          { title: 'Authors', url: '/dashboard/content/author', icon: 'userPen' },
          { title: 'Tags', url: '/dashboard/catalog/tag', icon: 'tag' },
          {
            title: 'Service categories',
            url: '/dashboard/catalog/service_category',
            icon: 'workspace'
          },
          {
            title: 'Section templates',
            url: '/dashboard/catalog/section_template',
            icon: 'template'
          }
        ]
      }
    ]
  },
  {
    label: 'Site',
    items: [
      { title: 'Media', url: '/dashboard/media', icon: 'media', shortcut: ['g', 'm'] },
      {
        title: 'Navigation',
        url: '/dashboard/navigation',
        icon: 'navigation',
        shortcut: ['g', 'n']
      },
      { title: 'Footer', url: '/dashboard/footer', icon: 'footer', shortcut: ['g', 'f'] },
      { title: 'SEO', url: '/dashboard/seo', icon: 'seo', shortcut: ['g', 'e'] },
      { title: 'Settings', url: '/dashboard/settings', icon: 'settings', shortcut: ['g', 's'] }
    ]
  },
  {
    label: 'Admin',
    items: [
      {
        title: 'Users & roles',
        url: '/dashboard/users',
        icon: 'users',
        roles: ['owner'],
        shortcut: ['g', 'u']
      },
      { title: 'AI agents', url: '/dashboard/agents', icon: 'sparkles' }
    ]
  }
];

/** The "New…" menu: the things people make most, each opening its blank editor. */
export const createItems: CreateItem[] = [
  { title: 'Page', url: '/dashboard/pages?new=1', icon: 'page' },
  { title: 'Blog post', url: '/dashboard/catalog/post/new', icon: 'post' },
  { title: 'Case study', url: '/dashboard/catalog/case_study/new', icon: 'badgeCheck' },
  { title: 'Service', url: '/dashboard/catalog/service/new', icon: 'product' },
  { title: 'Industry', url: '/dashboard/catalog/industry/new', icon: 'industry' },
  { title: 'Testimonial', url: '/dashboard/content/testimonial/new', icon: 'quote' },
  { title: 'FAQ', url: '/dashboard/content/faq/new', icon: 'help' },
  { title: 'Team member', url: '/dashboard/content/team_member/new', icon: 'teams' }
];

function visible(item: NavItem, role: AdminRole): NavItem | null {
  if (item.roles && !item.roles.includes(role)) return null;
  const items = item.items
    ?.map((child) => visible(child, role))
    .filter((x): x is NavItem => x !== null);
  // A folder whose children are all hidden goes too.
  if (item.items && items?.length === 0) return null;
  return { ...item, items };
}

/** The navigation a role may see; empty groups are dropped. */
export function navGroupsFor(role: AdminRole, groups: NavGroup[] = navGroups): NavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.map((item) => visible(item, role)).filter((x): x is NavItem => x !== null)
    }))
    .filter((group) => group.items.length > 0);
}

/** The "New…" entries a role may use. */
export function createItemsFor(role: AdminRole, items: CreateItem[] = createItems): CreateItem[] {
  return items.filter((item) => !item.roles || item.roles.includes(role));
}

/** The sidebar icon of the screen at `url`, so a list's empty state matches its nav item. */
export function navIconFor(url: string): NavItem['icon'] {
  return navLinks(navGroups).find((item) => item.url === url)?.icon;
}

/** Every link in the navigation, folders opened: what the command menu and shortcuts go to. */
export function navLinks(groups: NavGroup[]): NavItem[] {
  return groups.flatMap((group) =>
    group.items.flatMap((item) => (item.items?.length ? item.items : [item]))
  );
}
