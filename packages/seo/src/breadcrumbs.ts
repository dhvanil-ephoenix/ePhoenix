import { absoluteUrl, normalizePath } from './url';

export interface BreadcrumbSegment {
  name: string;
  path: string;
}

export interface BreadcrumbItem {
  name: string;
  /** Normalised path, for links in the visible breadcrumb. */
  path: string;
  /** Absolute URL, for BreadcrumbList. */
  url: string;
  position: number;
  /** True for the last item (the current page). */
  current: boolean;
}

/** Splits an optional #fragment off a path (a fragment links to a section of an ancestor page). */
function splitFragment(path: string): { path: string; fragment: string } {
  const at = path.indexOf('#');
  if (at < 0) return { path, fragment: '' };
  const fragment = path.slice(at + 1).toLowerCase();
  return {
    path: path.slice(0, at),
    fragment: /^[a-z0-9-]{1,80}$/.test(fragment) ? `#${fragment}` : ''
  };
}

/**
 * The breadcrumb trail for a page: Home followed by the given segments. The same trail feeds the
 * visible <Breadcrumbs> and the BreadcrumbList schema, so they can never disagree. Segments that
 * resolve to the home path, or repeat the previous path, are dropped. A segment may point at a
 * section of a page with a #fragment (lower-case words and '-'), e.g. /services#cloud.
 */
export function breadcrumbTrail(
  siteUrl: string,
  segments: readonly BreadcrumbSegment[],
  homeName = 'Home'
): BreadcrumbItem[] {
  const all = [{ name: homeName, path: '/' }, ...segments];
  const kept: BreadcrumbSegment[] = [];
  for (const segment of all) {
    const { path: bare, fragment } = splitFragment(segment.path);
    const base = normalizePath(bare);
    const path = `${base}${fragment}`;
    const name = segment.name.trim();
    if (!name) continue;
    if (kept.length > 0 && ((base === '/' && !fragment) || path === kept[kept.length - 1]?.path))
      continue;
    kept.push({ name, path });
  }
  return kept.map((segment, index) => {
    const { path: bare, fragment } = splitFragment(segment.path);
    return {
      name: segment.name,
      path: segment.path,
      url: `${absoluteUrl(siteUrl, bare)}${fragment}`,
      position: index + 1,
      current: index === kept.length - 1
    };
  });
}
