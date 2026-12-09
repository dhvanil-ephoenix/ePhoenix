import { catalog, collections, type CatalogType, type CollectionType } from '@ephoenix/content';
import { defOf, editHref, publicPathOf, type EditableKind } from '@/features/publishing/entities';
import { statusOf } from '@/lib/status';
import type { EntityRow, ListParams, ListStatus, SortColumn } from './options';

export * from './options';

/** What a list reads its rows from. */
export interface ListSource {
  kind: EditableKind;
  table: string;
  titleField: string;
  /** The second column: a page's path or an item's slug. */
  detailField: 'path' | 'slug' | null;
  /** The field holding the item's picture, for a thumbnail. */
  imageField: string | null;
  /** The kind's own order, when the list isn't sorted by a column. */
  defaultOrder: { column: string; ascending: boolean };
  /** The list screen (rows open at `${base}/${key}`). */
  base: string;
}

function shapeOf(schema: unknown): Record<string, unknown> {
  const shape = (schema as { shape?: Record<string, unknown> }).shape;
  return shape && typeof shape === 'object' ? shape : {};
}

/** The picture a kind shows in its list: its first image field, not a share image. */
function imageFieldOf(fields: readonly { name: string; type: string }[]): string | null {
  return fields.find((f) => f.type === 'media' && !f.name.startsWith('og_'))?.name ?? null;
}

/** The list source for pages, a catalogue kind or a collection. */
export function listSourceFor(kind: EditableKind): ListSource {
  if (kind === 'page') {
    return {
      kind,
      table: 'pages',
      titleField: 'title',
      detailField: 'path',
      imageField: null,
      defaultOrder: { column: 'path', ascending: true },
      base: '/dashboard/pages'
    };
  }
  const def = kind in catalog ? catalog[kind as CatalogType] : collections[kind as CollectionType];
  if (!def) throw new Error(`No list for ${kind}`);
  const shape = shapeOf(def.schema);
  const fields = defOf(kind).fields;
  return {
    kind,
    table: def.table,
    titleField: def.titleField,
    detailField: 'slug' in shape ? 'slug' : null,
    imageField: imageFieldOf(fields),
    defaultOrder:
      'sort' in shape
        ? { column: 'sort', ascending: true }
        : 'published_at' in shape
          ? { column: 'published_at', ascending: false }
          : { column: def.titleField, ascending: true },
    base: defOf(kind).href
  };
}

/** The column and direction a list is ordered by. */
export function orderFor(
  source: ListSource,
  sort: string | null
): { column: string; ascending: boolean } {
  if (!sort) return source.defaultOrder;
  const descending = sort.startsWith('-');
  const key = (descending ? sort.slice(1) : sort) as SortColumn;
  const column =
    key === 'updated'
      ? 'updated_at'
      : key === 'detail' && source.detailField
        ? source.detailField
        : source.titleField;
  return { column, ascending: !descending };
}

/** An open draft of a list's kind, as publish_queue holds it. */
export interface ListDraft {
  id: string;
  entity_key: string;
  status: 'draft' | 'scheduled';
  action: 'upsert' | 'delete';
  payload: unknown;
  publish_at: string | null;
  updated_at: string;
}

type Row = Record<string, unknown>;
const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** A draft's payload as a row (empty for a delete). */
const payloadOf = (draft: ListDraft): Row =>
  draft.payload && typeof draft.payload === 'object' ? (draft.payload as Row) : {};

function draftInfo(draft: ListDraft | undefined) {
  return draft ? { status: draft.status, action: draft.action, publishAt: draft.publish_at } : null;
}

/** A live row, showing its draft's title and path when changes are waiting. */
export function liveRow(
  source: ListSource,
  row: Row,
  draft: ListDraft | undefined,
  thumbs: ReadonlyMap<string, string>
): EntityRow {
  const key = String(row.id);
  const shown = draft?.action === 'upsert' ? { ...row, ...payloadOf(draft) } : row;
  const image = source.imageField ? text(shown[source.imageField]) : '';
  return {
    key,
    title: text(shown[source.titleField]).trim() || 'Untitled',
    detail: source.detailField ? text(shown[source.detailField]) || null : null,
    status: statusOf({ isLive: true, hidden: row.published === false, draft: draftInfo(draft) }),
    updatedAt: text(draft?.updated_at) || text(row.updated_at),
    queueId: draft?.id ?? null,
    isLive: true,
    publicPath:
      row.published === false
        ? null
        : source.kind === 'page'
          ? text(row.path) || null
          : publicPathOf(source.kind, row),
    thumb: image ? (thumbs.get(image) ?? null) : null,
    url: editHref(source.kind, key)
  };
}

/** A draft that was never published (it has no row yet). */
export function draftRow(
  source: ListSource,
  draft: ListDraft,
  thumbs: ReadonlyMap<string, string>
): EntityRow {
  const payload = payloadOf(draft);
  const image = source.imageField ? text(payload[source.imageField]) : '';
  return {
    key: draft.entity_key,
    title: text(payload[source.titleField]).trim() || 'Untitled',
    detail: source.detailField ? text(payload[source.detailField]) || null : null,
    status: statusOf({ isLive: false, draft: draftInfo(draft) }),
    updatedAt: draft.updated_at,
    queueId: draft.id,
    isLive: false,
    publicPath: null,
    thumb: image ? (thumbs.get(image) ?? null) : null,
    url: editHref(source.kind, draft.entity_key)
  };
}

/** Every word of the search appears in the title or the path/slug. */
export function matchesSearch(row: Pick<EntityRow, 'title' | 'detail'>, q: string): boolean {
  if (!q) return true;
  const haystack = `${row.title} ${row.detail ?? ''}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

/**
 * The never-published drafts a list shows: those matching the search and the status filter,
 * newest first, or sorted like the rest when a column is chosen.
 */
export function newDraftRows(
  source: ListSource,
  drafts: readonly ListDraft[],
  existing: ReadonlySet<string>,
  params: Pick<ListParams, 'q' | 'status' | 'sort'>,
  thumbs: ReadonlyMap<string, string> = new Map()
): EntityRow[] {
  if (params.status === 'live' || params.status === 'changes') return [];
  const rows = drafts
    .filter((d) => d.action === 'upsert' && !existing.has(d.entity_key))
    .filter((d) => params.status !== 'scheduled' || d.status === 'scheduled')
    .filter((d) => params.status !== 'draft' || d.status === 'draft')
    .map((d) => draftRow(source, d, thumbs))
    .filter((row) => matchesSearch(row, params.q));
  const { column, ascending } = orderFor(source, params.sort ?? '-updated');
  const valueOf = (row: EntityRow) =>
    column === 'updated_at'
      ? row.updatedAt
      : column === source.detailField
        ? (row.detail ?? '')
        : row.title.toLowerCase();
  return rows.toSorted((a, b) => {
    const cmp = valueOf(a) < valueOf(b) ? -1 : valueOf(a) > valueOf(b) ? 1 : 0;
    return ascending ? cmp : -cmp;
  });
}

/** Which live rows the status filter keeps: all of them, or only those with a draft of a kind. */
export function liveKeysFor(
  status: ListStatus,
  drafts: readonly ListDraft[],
  existing: ReadonlySet<string>
): string[] | null {
  if (status === 'all' || status === 'live') return null;
  if (status === 'draft') return [];
  return drafts
    .filter((d) => existing.has(d.entity_key))
    .filter((d) => (status === 'scheduled' ? d.status === 'scheduled' : d.status === 'draft'))
    .map((d) => d.entity_key);
}
