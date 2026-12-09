import type { DiffSegment } from '@ephoenix/content';
import { describePath } from '@/features/history/labels';
import type { EditableKind } from '@/features/publishing/entities';

/**
 * What a failed save found, in a form the editor can show and take you to: each problem's field
 * (as the form names it), where it is in words, the section and the section tab it is in, sorted
 * the way the screen reads.
 */

type Row = Record<string, unknown>;
export type Segment = string | number;

/** A rule's complaint, as zod reports it: where (a path) and what. */
export interface RawIssue {
  path: readonly PropertyKey[];
  message: string;
}

/** One thing to fix before the save can go through. */
export interface Issue {
  /** The field's name as the form writes it (and `data-field` carries it): `sections[2].data.items[0].title`. */
  path: string;
  segments: Segment[];
  message: string;
  /** Where it is, in words: "Section 3 (Tech stack) › Groups › Group 2 › Tools". */
  label: string;
  /** The section it is in (by index), or null for the item's own fields. */
  section: number | null;
  /** The section tab it is on: Design for the section's design (or a custom section's look). */
  tab: 'content' | 'design' | null;
}

/** Lists whose items are named by id in readable paths (and by position in form names). */
const PARTS = new Set(['sections', 'rows', 'columns', 'elements']);

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A path as the form names fields: `sections[2].data.title`. */
export function fieldName(segments: readonly Segment[]): string {
  let out = '';
  for (const segment of segments) {
    if (typeof segment === 'number') out += `[${segment}]`;
    else out += out ? `.${segment}` : segment;
  }
  return out;
}

/** The field and each field around it, innermost first: where to look when one isn't shown. */
export function ancestors(segments: readonly Segment[]): string[] {
  const names: string[] = [];
  for (let end = segments.length; end > 0; end--) names.push(fieldName(segments.slice(0, end)));
  return names;
}

/** A form path with sections, rows, columns and elements named by id, for `describePath`. */
function withIds(segments: readonly Segment[], values: unknown): DiffSegment[] {
  const out: DiffSegment[] = [];
  let value: unknown = values;
  for (const [i, segment] of segments.entries()) {
    const prev = segments[i - 1];
    if (typeof segment === 'number' && typeof prev === 'string' && PARTS.has(prev)) {
      const item = Array.isArray(value) ? value[segment] : undefined;
      out.push(isRow(item) && typeof item.id === 'string' ? { id: item.id } : segment);
    } else out.push(segment);
    value =
      Array.isArray(value) && typeof segment === 'number'
        ? value[segment]
        : isRow(value) && typeof segment === 'string'
          ? value[segment]
          : undefined;
  }
  return out;
}

/** The section tab a path is on: Design for `data.design…` (and a custom section's `data.style…`). */
function tabOf(segments: readonly Segment[], values: unknown): Issue['tab'] {
  const [list, index, data, key] = segments;
  if (list !== 'sections' || typeof index !== 'number' || data !== 'data') return null;
  if (typeof key !== 'string') return 'content';
  if (key === 'design') return 'design';
  const sections = isRow(values) && Array.isArray(values.sections) ? values.sections : [];
  const section: unknown = sections[index];
  return key === 'style' && isRow(section) && section.type === 'custom' ? 'design' : 'content';
}

/**
 * The problems to show, from what the rules reported: one per field and message, in the order the
 * screen reads (the main column, the sections top to bottom, then the side panel's `side` fields).
 */
export function issuesFrom(
  raw: readonly RawIssue[],
  values: unknown,
  kind: EditableKind,
  side: ReadonlySet<string> = new Set()
): Issue[] {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const { path, message } of raw) {
    const segments = path.filter((s): s is Segment => typeof s !== 'symbol');
    const name = fieldName(segments);
    if (seen.has(`${name}\n${message}`)) continue;
    seen.add(`${name}\n${message}`);
    issues.push({
      path: name,
      segments,
      message,
      label: describePath(kind, withIds(segments, values), values).label,
      section: segments[0] === 'sections' && typeof segments[1] === 'number' ? segments[1] : null,
      tab: tabOf(segments, values)
    });
  }
  const rank = (issue: Issue) =>
    issue.segments[0] === 'sections' ? 1 : side.has(String(issue.segments[0])) ? 2 : 0;
  return issues
    .map((issue, order) => ({ issue, order }))
    .toSorted(
      (a, b) =>
        rank(a.issue) - rank(b.issue) ||
        (a.issue.section ?? -1) - (b.issue.section ?? -1) ||
        a.order - b.order
    )
    .map(({ issue }) => issue);
}

/**
 * In a custom section, the part a problem is in: its element's id, or its row's for a row's own
 * field (the builder selects that part to show its fields). Null anywhere else.
 */
export function customPartOf(segments: readonly Segment[], values: unknown): string | null {
  const [list, s, data, rowsKey, r, columnsKey, c, elementsKey, e] = segments;
  if (list !== 'sections' || data !== 'data' || rowsKey !== 'rows') return null;
  if (typeof s !== 'number' || typeof r !== 'number') return null;
  const sections = isRow(values) && Array.isArray(values.sections) ? values.sections : [];
  const section: unknown = sections[s];
  const rows = isRow(section) && isRow(section.data) ? section.data.rows : undefined;
  const row: unknown = Array.isArray(rows) ? rows[r] : undefined;
  if (!isRow(row)) return null;
  const idOf = (item: unknown) => (isRow(item) && typeof item.id === 'string' ? item.id : null);
  if (columnsKey === 'columns' && typeof c === 'number' && elementsKey === 'elements') {
    const column: unknown = Array.isArray(row.columns) ? row.columns[c] : undefined;
    const elements = isRow(column) && Array.isArray(column.elements) ? column.elements : [];
    const element = typeof e === 'number' ? idOf(elements[e]) : null;
    if (element) return element;
  }
  return idOf(row);
}

/** The sections holding a problem, by index. */
export function sectionIndexes(issues: readonly Issue[]): number[] {
  return [...new Set(issues.flatMap((issue) => issue.section ?? []))].toSorted((a, b) => a - b);
}

/** The bit of a TanStack form that `clearSubmitErrors` needs (its own types are keyed by its values). */
interface ErrorsForm {
  state: { fieldMeta: object };
  setFieldMeta: unknown;
}
type FieldMetaUpdate = (prev: { errorMap?: Record<string, unknown> }) => unknown;

/**
 * Forgets the errors the last save attempt left on fields, so the next one checks every rule
 * again. Without this, an error at a field nothing shows (a section since closed, an item since
 * moved) keeps the form invalid, and every later save fails without looking.
 */
export function clearSubmitErrors(form: ErrorsForm) {
  const setMeta = form.setFieldMeta as (name: string, update: FieldMetaUpdate) => void;
  const metas = form.state.fieldMeta as Record<string, { errorMap?: Record<string, unknown> }>;
  for (const [name, meta] of Object.entries(metas)) {
    if (meta?.errorMap?.onSubmit === undefined) continue;
    setMeta.call(form, name, (prev) => ({
      ...prev,
      errorMap: { ...prev.errorMap, onSubmit: undefined }
    }));
  }
}
