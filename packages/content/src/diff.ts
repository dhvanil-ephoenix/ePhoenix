/**
 * Structural diff of two saved payloads (two versions of one item), for the
 * history compare view and the agents' compare tool. Pure and
 * dependency-free.
 *
 * - Objects are compared key by key. A missing key, undefined, null and an
 *   object holding only such values are all "nothing": nothing on both sides
 *   is no change (a payload that gained `seo.llms_intro: null` is the same
 *   page). A value against nothing is 'added' or 'removed'; null against a
 *   value is 'changed'.
 * - An `id` key on one side only is a row id one source includes and the
 *   other does not (a live row against its stored payload), not a change.
 * - Arrays whose items all carry a string `id` (sections, rows, columns,
 *   elements) are matched by id: path segment `{ id }`, items only in
 *   `after` are 'added', only in `before` 'removed', and items that changed
 *   place are 'moved' (their inner changes are listed after the move).
 * - Every other array is one value: 'changed' with before and after.
 * - A null or undefined side at the top (a created or deleted item) gives a
 *   single 'added' or 'removed' entry at path [].
 *
 * Entries come in the document order of `after`, removals last.
 */

export type DiffChange = 'added' | 'removed' | 'changed' | 'moved';
export type DiffSegment = string | number | { id: string };

export interface DiffEntry {
  path: DiffSegment[];
  change: DiffChange;
  before?: unknown;
  after?: unknown;
  /** 'moved': index in the before and after arrays. */
  from?: number;
  to?: number;
}

type Row = Record<string, unknown>;
type IdItem = Row & { id: string };

export function diffPayload(before: unknown, after: unknown): DiffEntry[] {
  const hasBefore = before !== null && before !== undefined;
  const hasAfter = after !== null && after !== undefined;
  if (!hasBefore && !hasAfter) return [];
  if (!hasBefore) return [{ path: [], change: 'added', after }];
  if (!hasAfter) return [{ path: [], change: 'removed', before }];
  const out: DiffEntry[] = [];
  walk(before, after, [], out);
  return out;
}

/** Deep equality where missing, undefined, null and all-nothing objects are the same. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (isNothing(a) && isNothing(b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => sameValue(item, b[i]));
  }
  if (!isRow(a) || !isRow(b)) return false;
  return unionKeys(a, b).every(
    (key) => oneSidedId(key, a[key], b[key]) || sameValue(a[key], b[key])
  );
}

/** Missing, undefined, null, or an object whose values are all nothing ({} included). */
export function isNothing(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  return isRow(value) && Object.values(value).every(isNothing);
}

/** An `id` key present on one side only (see the header). */
function oneSidedId(key: string, a: unknown, b: unknown): boolean {
  return key === 'id' && (a === undefined || b === undefined);
}

function walk(before: unknown, after: unknown, path: DiffSegment[], out: DiffEntry[]): void {
  if (sameValue(before, after)) return;
  if (isRow(before) && isRow(after)) return walkObject(before, after, path, out);
  if (Array.isArray(before) && Array.isArray(after) && isIdList(before) && isIdList(after)) {
    return walkIdList(before, after, path, out);
  }
  out.push({ path, change: 'changed', before, after });
}

function walkObject(before: Row, after: Row, path: DiffSegment[], out: DiffEntry[]): void {
  for (const key of unionKeys(after, before)) {
    const b = before[key];
    const a = after[key];
    if (oneSidedId(key, b, a) || (isNothing(b) && isNothing(a))) continue;
    const at = [...path, key];
    // Two objects are compared inside; otherwise null against a value is a change of that value,
    // and missing (or an empty object) against a value is added or removed.
    if (isRow(b) && isRow(a)) walk(b, a, at, out);
    else if (b === undefined || (isNothing(b) && b !== null)) {
      out.push({ path: at, change: 'added', after: a });
    } else if (a === undefined || (isNothing(a) && a !== null)) {
      out.push({ path: at, change: 'removed', before: b });
    } else walk(b, a, at, out);
  }
}

function walkIdList(before: IdItem[], after: IdItem[], path: DiffSegment[], out: DiffEntry[]) {
  const beforeIndex = new Map(before.map((item, i) => [item.id, i]));
  const afterIds = new Set(after.map((item) => item.id));
  const moved = movedIds(
    before.filter((item) => afterIds.has(item.id)).map((item) => item.id),
    after.filter((item) => beforeIndex.has(item.id)).map((item) => item.id)
  );

  for (const [to, item] of after.entries()) {
    const at = [...path, { id: item.id }];
    const from = beforeIndex.get(item.id);
    if (from === undefined) {
      out.push({ path: at, change: 'added', after: item });
      continue;
    }
    if (moved.has(item.id)) out.push({ path: at, change: 'moved', from, to });
    walk(before[from], item, at, out);
  }
  for (const item of before) {
    if (!afterIds.has(item.id)) {
      out.push({ path: [...path, { id: item.id }], change: 'removed', before: item });
    }
  }
}

/**
 * The shared ids that changed place: those outside the longest run kept in
 * order, so dragging one section past others marks only that section.
 */
function movedIds(before: string[], after: string[]): Set<string> {
  const n = before.length;
  const m = after.length;
  // lengths[i][j]: longest common subsequence of before[i..] and after[j..].
  const lengths = Array.from({ length: n + 1 }, () => Array.from({ length: m + 1 }, () => 0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lengths[i]![j] =
        before[i] === after[j]
          ? lengths[i + 1]![j + 1]! + 1
          : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
    }
  }
  const kept = new Set<string>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      kept.add(before[i]!);
      i++;
      j++;
    } else if (lengths[i + 1]![j]! >= lengths[i]![j + 1]!) i++;
    else j++;
  }
  return new Set(after.filter((id) => !kept.has(id)));
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Every item an object with a string id, ids unique (an empty list qualifies). */
function isIdList(list: unknown[]): list is IdItem[] {
  const ids = new Set<string>();
  for (const item of list) {
    if (!isRow(item) || typeof item.id !== 'string' || ids.has(item.id)) return false;
    ids.add(item.id);
  }
  return true;
}

/** Keys of `first` in order, then the keys only in `second`. */
function unionKeys(first: Row, second: Row): string[] {
  const keys = Object.keys(first);
  for (const key of Object.keys(second)) if (!Object.hasOwn(first, key)) keys.push(key);
  return keys;
}
