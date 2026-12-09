'use client';

import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { useBreadcrumbTitles } from '@/components/app/breadcrumb-title';
import type { NavGroup } from '@/types';

export type BreadcrumbItem = {
  title: string;
  link: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Path segments that only group routes: they have no page of their own, so no crumb. */
const GROUPING = new Set(['catalog', 'content']);

/** Crumbs whose own address has no page, sent to the list that shows them instead. */
function linkFor(segments: string[], index: number, path: string): string {
  // /dashboard/seo/<kind> is a tab of the SEO page, not a page.
  if (segments[1] === 'seo' && index === 2) return `/dashboard/seo?tab=${segments[2]}`;
  return path;
}

/**
 * The trail for a dashboard path, starting below the dashboard itself: list pages take their
 * sidebar name ("FAQs", not "Faq"), a record takes the title its page gave it (BreadcrumbTitle)
 * or reads "Edit" until then, and grouping segments with no page of their own are left out so
 * every crumb links somewhere real.
 */
export function breadcrumbsFor(
  pathname: string,
  navGroups: NavGroup[] = [],
  named: Readonly<Record<string, string>> = {}
): BreadcrumbItem[] {
  const titles = new Map<string, string>();
  for (const group of navGroups) {
    for (const item of group.items) {
      titles.set(item.url, item.title);
      for (const child of item.items ?? []) titles.set(child.url, child.title);
    }
  }
  const segments = pathname.split('/').filter(Boolean);
  const crumbs: BreadcrumbItem[] = [];
  segments.forEach((segment, index) => {
    if (index === 0 && segment === 'dashboard') return;
    if (GROUPING.has(segment) && index === 1 && segments[0] === 'dashboard') return;
    const path = `/${segments.slice(0, index + 1).join('/')}`;
    const title =
      named[path] ??
      titles.get(path) ??
      (UUID.test(segment)
        ? 'Edit'
        : segment === 'new'
          ? 'New'
          : (() => {
              const words = decodeURIComponent(segment).replace(/[-_]+/g, ' ');
              return words.charAt(0).toUpperCase() + words.slice(1);
            })());
    crumbs.push({ title, link: linkFor(segments, index, path) });
  });
  return crumbs;
}

export function useBreadcrumbs(navGroups?: NavGroup[]) {
  const pathname = usePathname();
  const named = useBreadcrumbTitles();
  return useMemo(() => breadcrumbsFor(pathname, navGroups, named), [pathname, navGroups, named]);
}
