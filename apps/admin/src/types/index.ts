import type { AdminRole } from '@ephoenix/db';
import type { Icons } from '@/components/icons';

export interface NavItem {
  title: string;
  url: string;
  disabled?: boolean;
  external?: boolean;
  shortcut?: [string, string];
  icon?: keyof typeof Icons;
  label?: string;
  description?: string;
  isActive?: boolean;
  items?: NavItem[];
  /** Only these roles see the item (omitted: every admin). */
  roles?: AdminRole[];
  /** A count shown beside the item in the sidebar (see ShellCounts). */
  count?: 'leads' | 'drafts';
}

/** What the sidebar counts: new leads, and drafts waiting to be published. */
export interface ShellCounts {
  leads: number;
  drafts: number;
}

/** One entry in the "New…" menu. */
export interface CreateItem {
  title: string;
  url: string;
  icon: keyof typeof Icons;
  roles?: AdminRole[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}
