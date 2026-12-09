import {
  blockRegistry,
  CUSTOM_SECTION_FIELDS,
  ELEMENT_COMMON_FIELDS,
  ELEMENTS,
  isBlockType,
  richTextToPlain,
  ROW_FIELDS,
  ROW_LAYOUT_KEYS,
  ROW_LAYOUT_LABELS,
  type DiffEntry,
  type DiffSegment
} from '@ephoenix/content';
import type { FieldDef, RefCollection } from '@ephoenix/content/fields';
import {
  defOf,
  EDITABLE,
  editHref,
  kindOf,
  labelFor,
  type EditableKind
} from '@/features/publishing/entities';
import { timeAgo } from '@/lib/format';

/**
 * Readable names for diff paths and values ("Section 2 (Call-to-action
 * banner) › Heading"), from the same field definitions the admin forms use.
 */

type Row = Record<string, unknown>;

/** Where a path segment is read: the parts with their own id lists, or plain fields. */
type Scope = 'entity' | 'section' | 'custom' | 'row' | 'column' | 'element' | 'fields';

export interface PathInfo {
  label: string;
  /** The field the path ends on, when it is one (for showing its values). */
  field: FieldDef | null;
}

const SEPARATOR = ' › ';

/** Names of media and referenced rows by id, for showing ids as what they are. */
export type Names = Readonly<Record<string, string>>;

/**
 * The label of a diff path, resolving positions and types from `payload`. `kind` null is an item
 * with no editable definition (media): its keys are named in sentence case.
 */
export function labelForPath(
  kind: EditableKind | null,
  path: DiffSegment[],
  payload: unknown
): string {
  return describePath(kind, path, payload).label;
}

export function describePath(
  kind: EditableKind | null,
  path: DiffSegment[],
  payload: unknown
): PathInfo {
  if (path.length === 0) return { label: kind ? labelFor(kind, payload) : 'Item', field: null };
  const def = kind ? defOf(kind) : { fields: [] as FieldDef[], sections: false };

  const parts: string[] = [];
  let scope: Scope = 'entity';
  let fields: FieldDef[] = def.fields;
  let field: FieldDef | null = null;
  let value: unknown = payload;
  let sectionType = '';

  for (let i = 0; i < path.length; i++) {
    const segment = path[i]!;

    if (typeof segment !== 'string') {
      // An item of a list that is not one of the known parts.
      const list = Array.isArray(value) ? value : [];
      const index =
        typeof segment === 'number' ? segment : list.findIndex((item) => idOf(item) === segment.id);
      const noun = field?.type === 'list' ? (field.itemLabel ?? 'Item') : 'Item';
      parts.push(index >= 0 ? `${noun} ${index + 1}` : noun);
      value = index >= 0 ? list[index] : undefined;
      fields = field?.type === 'list' ? field.fields : [];
      field = null;
      scope = 'fields';
      continue;
    }

    const next = path[i + 1];
    const child = isRow(value) ? value[segment] : undefined;
    const part = partList(scope, segment, def.sections === true);

    if (part && next !== undefined && typeof next === 'object') {
      const list = Array.isArray(child) ? child : [];
      const index = list.findIndex((item) => idOf(item) === next.id);
      const item = index >= 0 ? list[index] : undefined;
      const position = index >= 0 ? ` ${index + 1}` : '';
      const type = isRow(item) && typeof item.type === 'string' ? item.type : '';
      i++;
      field = null;
      value = item;
      if (part === 'sections') {
        sectionType = type;
        parts.push(`Section${position}${type ? ` (${blockLabel(type)})` : ''}`);
        scope = 'section';
        fields = [];
      } else if (part === 'rows') {
        parts.push(`Row${position}`);
        scope = 'row';
        fields = [LAYOUT_FIELD, ...ROW_FIELDS];
      } else if (part === 'columns') {
        if (list.length !== 1) parts.push(`Column${position}`);
        scope = 'column';
        fields = [];
      } else {
        parts.push(`Element${position}`);
        scope = 'element';
        fields = [...elementFields(type), ...ELEMENT_COMMON_FIELDS];
      }
      continue;
    }

    if (scope === 'section' && segment === 'data') {
      scope = sectionType === 'custom' ? 'custom' : 'fields';
      fields = sectionType === 'custom' ? CUSTOM_SECTION_FIELDS : blockFields(sectionType);
      value = child;
      continue;
    }

    const found = fields.find((f) => f.name === segment) ?? null;
    parts.push(found ? found.label : (SPECIAL_KEYS[segment] ?? sentenceCase(segment)));
    field = found;
    fields = found && (found.type === 'group' || found.type === 'list') ? found.fields : [];
    value = child;
    if (scope !== 'fields' && !part) scope = 'fields';
  }

  return { label: parts.join(SEPARATOR), field };
}

/**
 * A short readable form of a stored value: text as written, lists joined,
 * objects as a few named parts. Never a JSON dump.
 */
export function summarizeValue(
  value: unknown,
  field: FieldDef | null = null,
  names: Names = {}
): string {
  if (value === null || value === undefined || value === '') return 'Empty';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    if (field?.type === 'select') {
      return field.options.find((o) => o.value === value)?.label ?? value;
    }
    if (field?.type === 'media') return names[value] ?? `Image ${value.slice(0, 8)}`;
    if (field?.type === 'ref') return names[value] ?? `Item ${value.slice(0, 8)}`;
    return value;
  }
  if (Array.isArray(value)) return summarizeList(value, field, names);
  if (isRow(value)) return summarizeObject(value);
  return String(value);
}

const MAX_PARTS = 4;
const MAX_TEXT = 140;

function summarizeList(list: unknown[], field: FieldDef | null, names: Names): string {
  if (list.length === 0) return 'None';
  if (field?.type === 'refs' || field?.type === 'media') {
    const named = list.map((item) => (typeof item === 'string' ? names[item] : undefined));
    if (named.every((name) => name !== undefined)) return clip(joinNames(named as string[]));
    return list.length === 1 ? '1 item' : `${list.length} items`;
  }
  const texts = list.map((item) =>
    typeof item === 'string' || typeof item === 'number' ? String(item) : nameOf(item)
  );
  if (texts.every((text) => text !== '')) return clip(joinNames(texts));
  return list.length === 1 ? '1 item' : `${list.length} items`;
}

function summarizeObject(row: Row): string {
  if ('root' in row) return clip(richTextToPlain(row)) || 'Empty';
  if (typeof row.type === 'string' && isRow(row.data)) {
    const name = nameOf(row.data);
    const label = `${blockLabel(row.type)} section`;
    return name ? `${label}: ${clip(name)}` : label;
  }
  if (typeof row.type === 'string' && Object.hasOwn(ELEMENTS, row.type)) {
    const name = nameOf(row);
    const label = ELEMENTS[row.type as keyof typeof ELEMENTS].label;
    return name ? `${label}: ${clip(name)}` : label;
  }
  if (typeof row.layout === 'string' && Array.isArray(row.columns)) {
    return `Row: ${summarizeValue(row.layout, LAYOUT_FIELD)}`;
  }
  const name = nameOf(row);
  if (name) return clip(name);
  const shown = Object.entries(row)
    .filter(([key, v]) => key !== 'id' && v !== null && v !== undefined && v !== '')
    .slice(0, MAX_PARTS)
    .map(([key, v]) => `${sentenceCase(key)}: ${shortValue(v)}`);
  return shown.length > 0 ? shown.join('; ') : 'Empty';
}

/** One level deep, for the parts of an object summary. */
function shortValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' || typeof value === 'number') return clip(String(value), 40);
  if (Array.isArray(value)) return value.length === 1 ? '1 item' : `${value.length} items`;
  if (isRow(value)) return nameOf(value) ? clip(nameOf(value), 40) : '…';
  return String(value);
}

/** The text that names an item: its heading, title, label, name or text. */
function nameOf(value: unknown): string {
  if (!isRow(value)) return '';
  for (const key of NAME_KEYS) {
    const v = value[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (isRow(v) && 'root' in v) {
      const text = richTextToPlain(v);
      if (text) return text;
    }
  }
  return '';
}

const NAME_KEYS = [
  'heading',
  'headline',
  'title',
  'label',
  'name',
  'question',
  'text',
  'body',
  'value'
];

/** Keys with no field definition, named as the editors know them. */
const SPECIAL_KEYS: Record<string, string> = {
  hidden: 'Hidden',
  type: 'Type'
};

/** A row's layout is picked in the builder, not a form; described here for its labels. */
const LAYOUT_FIELD: FieldDef = {
  name: 'layout',
  label: 'Layout',
  type: 'select',
  options: ROW_LAYOUT_KEYS.map((value) => ({ value, label: ROW_LAYOUT_LABELS[value] }))
};

function partList(
  scope: Scope,
  key: string,
  hasSections: boolean
): 'sections' | 'rows' | 'columns' | 'elements' | null {
  if (scope === 'entity' && key === 'sections' && hasSections) return 'sections';
  if (scope === 'custom' && key === 'rows') return 'rows';
  if (scope === 'row' && key === 'columns') return 'columns';
  if (scope === 'column' && key === 'elements') return 'elements';
  return null;
}

function blockLabel(type: string): string {
  return isBlockType(type) ? blockRegistry[type].label : sentenceCase(type);
}

function blockFields(type: string): FieldDef[] {
  return isBlockType(type) ? blockRegistry[type].fields : [];
}

function elementFields(type: string): FieldDef[] {
  return Object.hasOwn(ELEMENTS, type) ? ELEMENTS[type as keyof typeof ELEMENTS].fields : [];
}

function idOf(item: unknown): unknown {
  return isRow(item) ? item.id : undefined;
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function joinNames(names: string[]): string {
  const shown = names.slice(0, MAX_PARTS).join(', ');
  return names.length > MAX_PARTS ? `${shown} and ${names.length - MAX_PARTS} more` : shown;
}

function clip(text: string, max = MAX_TEXT): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** 'og_image_media_id' → 'Og image media id', 'phoneOrder' → 'Phone order'. */
export function sentenceCase(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : key;
}

// ── Names to look up ──────────────────────────────────────────────────────

/** The media and collection ids a diff shows, so their names can be looked up once. */
export interface NameRequest {
  media: string[];
  refs: { collection: RefCollection; ids: string[] }[];
}

export function namesWanted(
  kind: EditableKind | null,
  entries: readonly DiffEntry[],
  before: unknown,
  after: unknown
): NameRequest {
  const media = new Set<string>();
  const refs = new Map<RefCollection, Set<string>>();
  for (const entry of entries) {
    const { field } = describePath(kind, entry.path, entry.change === 'removed' ? before : after);
    if (!field || (field.type !== 'media' && field.type !== 'ref' && field.type !== 'refs')) {
      continue;
    }
    const ids = [entry.before, entry.after].flatMap((v) => (Array.isArray(v) ? v : [v]));
    for (const id of ids) {
      if (typeof id !== 'string' || !id) continue;
      if (field.type === 'media') media.add(id);
      else {
        const set = refs.get(field.collection) ?? new Set<string>();
        set.add(id);
        refs.set(field.collection, set);
      }
    }
  }
  return {
    media: [...media],
    refs: [...refs].map(([collection, ids]) => ({ collection, ids: [...ids] }))
  };
}

// ── Versions and changesets in words ──────────────────────────────────────

export type VersionEvent =
  | 'baseline'
  | 'draft'
  | 'published'
  | 'scheduled'
  | 'discarded'
  | 'deleted'
  | 'restored'
  | 'media_created'
  | 'media_updated'
  | 'media_deleted'
  | 'media_restored';

export const EVENT_LABELS: Record<VersionEvent, string> = {
  baseline: 'Original',
  draft: 'Draft saved',
  published: 'Published',
  scheduled: 'Scheduled',
  discarded: 'Draft discarded',
  deleted: 'Deleted',
  restored: 'Restored',
  media_created: 'Uploaded',
  media_updated: 'Alt text changed',
  media_deleted: 'Deleted',
  media_restored: 'Restored'
};

export function eventLabel(event: string): string {
  return Object.hasOwn(EVENT_LABELS, event)
    ? EVENT_LABELS[event as VersionEvent]
    : sentenceCase(event);
}

export { timeAgo };

export interface VersionLike {
  seq: number;
  event: string;
  via: string;
  created_at: string;
  created_by_name: string | null;
}

/** "v12 · Published · admin@local.test via Claude · 2 min ago". */
export function versionLine(version: VersionLike, now: Date = new Date()): string {
  const who = version.via === 'schedule' ? 'on schedule' : (version.created_by_name ?? 'someone');
  return [`v${version.seq}`, eventLabel(version.event), who, timeAgo(version.created_at, now)]
    .filter(Boolean)
    .join(' · ');
}

/** Events whose version holds the content that was removed, so restoring the newest one helps. */
const UNDOABLE = new Set(['deleted', 'discarded', 'media_deleted']);

/** Whether a version can be brought back: any older one, or a newest one that removed content. */
export function canRestore(version: { event: string }, index: number): boolean {
  return index > 0 || UNDOABLE.has(version.event);
}

/**
 * The two versions to compare when one is picked: it against the newest; the newest against the
 * one before it. Versions are newest first. Null when there is nothing to compare with.
 */
export function defaultPair<T extends { id: string }>(
  versions: readonly T[],
  pickedId: string
): { before: T; after: T } | null {
  const index = versions.findIndex((v) => v.id === pickedId);
  if (index < 0) return null;
  if (index > 0) return { before: versions[index]!, after: versions[0]! };
  const previous = versions[1];
  return previous ? { before: previous, after: versions[0]! } : null;
}

/** Older first: [a, b] in version order, whichever was picked first. */
export function orderPair<T extends { seq: number }>(a: T, b: T): { before: T; after: T } {
  return a.seq <= b.seq ? { before: a, after: b } : { before: b, after: a };
}

/** An entity in the history: its name, its editor link and its editable kind (null for media). */
export function entityName(
  entityType: string,
  entityKey: string,
  label: string | null
): { text: string; href: string | null; kind: EditableKind | null } {
  if (entityType === 'media') {
    return { text: label ?? 'Image', href: '/dashboard/media', kind: null };
  }
  const kind = kindOf(entityType, entityKey);
  if (kind) return { text: label ?? EDITABLE[kind].label, href: editHref(kind, entityKey), kind };
  if (entityType === 'redirect')
    return { text: label ?? `Redirect ${entityKey}`, href: null, kind };
  return { text: label ?? `${sentenceCase(entityType)} ${entityKey}`, href: null, kind };
}

export const CHANGESET_STATUS: Record<string, string> = {
  open: 'Open',
  closed: 'Done',
  reverted: 'Reverted'
};

/**
 * The content a version leaves the item with, for comparing: nothing after a delete (its payload
 * is a copy of what was deleted), otherwise the payload.
 */
export function contentAfter(version: { event: string; payload: unknown } | null): unknown {
  if (!version || version.event === 'deleted') return null;
  return version.payload;
}

/** One lookup for several diffs. */
export function mergeNameRequests(requests: readonly NameRequest[]): NameRequest {
  const media = new Set<string>();
  const refs = new Map<RefCollection, Set<string>>();
  for (const request of requests) {
    for (const id of request.media) media.add(id);
    for (const { collection, ids } of request.refs) {
      const set = refs.get(collection) ?? new Set<string>();
      for (const id of ids) set.add(id);
      refs.set(collection, set);
    }
  }
  return {
    media: [...media],
    refs: [...refs].map(([collection, ids]) => ({ collection, ids: [...ids] }))
  };
}

/** A list cursor from the URL (?before=<created_at>&before_id=<id>), or null. */
export function cursorFrom(params: {
  before?: string;
  before_id?: string;
}): { at: string; id: string } | null {
  const { before, before_id } = params;
  if (!before || !before_id || Number.isNaN(Date.parse(before))) return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(before_id))
    return null;
  return { at: before, id: before_id };
}

/** The query string that continues a list after `row`. */
export function cursorQuery(row: { created_at: string; id: string }): string {
  return new URLSearchParams({ before: row.created_at, before_id: row.id }).toString();
}
