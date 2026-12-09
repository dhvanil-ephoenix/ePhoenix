import { catalog, collections, type CatalogType, type CollectionType } from '@ephoenix/content';
import type { Icons } from '@/components/icons';
import { editHref, type EditableKind } from '@/features/publishing/entities';
import { statusOf, type StatusKey } from '@/lib/status';

/** One record the command menu found. */
export interface SearchHit {
  id: string;
  title: string;
  /** A second line: the page's path, a lead's company, a file's type. */
  detail: string | null;
  url: string;
  /** Where it stands, for things that are published (not media or leads). */
  status: StatusKey | null;
}

export interface SearchGroup {
  label: string;
  icon: keyof typeof Icons;
  hits: SearchHit[];
}

/** A keyed kind the menu searches by its title column. */
export interface SearchSource {
  kind: EditableKind;
  table: string;
  titleField: string;
  label: string;
  icon: keyof typeof Icons;
}

/** The sidebar's icon for each kind (config/nav-config.ts), so results look like the nav. */
const ICONS: Partial<Record<EditableKind, keyof typeof Icons>> = {
  page: 'page',
  post: 'post',
  case_study: 'badgeCheck',
  service: 'product',
  industry: 'industry',
  service_category: 'workspace',
  tag: 'tag',
  section_template: 'template',
  testimonial: 'quote',
  faq: 'help',
  client: 'clients',
  stat: 'trendingUp',
  team_member: 'teams',
  author: 'userPen'
};

/** Pages first, then the catalogue, then the collections: the order people look for them in. */
export const SEARCH_SOURCES: SearchSource[] = [
  { kind: 'page', table: 'pages', titleField: 'title', label: 'Pages', icon: 'page' },
  ...(Object.keys(catalog) as CatalogType[]).map((type) => ({
    kind: type as EditableKind,
    table: catalog[type].table,
    titleField: catalog[type].titleField,
    label: catalog[type].label,
    icon: ICONS[type as EditableKind] ?? 'page'
  })),
  ...(Object.keys(collections) as CollectionType[]).map((type) => ({
    kind: type as EditableKind,
    table: collections[type].table,
    titleField: collections[type].titleField,
    label: collections[type].label,
    icon: ICONS[type as EditableKind] ?? 'page'
  }))
];

/** Results per kind. */
export const PER_KIND = 5;

/**
 * What was typed, ready for a title search: trimmed, spaces collapsed, at most 80 characters, and
 * without the characters that would break a PostgREST `or` filter. Null when under 2 characters.
 */
export function searchTerm(raw: string): string | null {
  const term = raw
    .replace(/[,()"\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return term.length >= 2 ? term : null;
}

/** A row of publish_queue, as far as the search needs it. */
export interface QueueRow {
  entity_type: string;
  entity_key: string;
  status: 'draft' | 'scheduled';
  action: 'upsert' | 'delete';
  publish_at: string | null;
  label: string | null;
}

/** Where a found record stands, from whether it is live and its open draft. */
export function hitStatus(isLive: boolean, draft: QueueRow | undefined, hidden = false): StatusKey {
  return statusOf({
    isLive,
    hidden,
    draft: draft
      ? { status: draft.status, action: draft.action, publishAt: draft.publish_at }
      : null
  }).key;
}

/**
 * The title a queue label carries ("FAQ: Do you sign NDAs?" → "Do you sign NDAs?"); the label is
 * the kind's name alone when the draft has no title yet.
 */
export function titleFromLabel(label: string | null): string {
  if (!label) return 'Untitled';
  const colon = label.indexOf(': ');
  return colon === -1 ? label : label.slice(colon + 2);
}

/** A found row of a keyed kind, as a hit. */
export function rowHit(
  source: SearchSource,
  row: Record<string, unknown>,
  draft: QueueRow | undefined
): SearchHit {
  const id = String(row.id);
  const title = String(row[source.titleField] ?? '').trim() || 'Untitled';
  return {
    id,
    title,
    detail: typeof row.path === 'string' ? row.path : null,
    url: editHref(source.kind, id),
    status: hitStatus(true, draft, row.published === false)
  };
}
