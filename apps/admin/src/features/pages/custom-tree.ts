import {
  newElement,
  newRow,
  ROW_LAYOUTS,
  type ElementType,
  type RowLayout
} from '@ephoenix/content';

/*
 * Edits to a custom section's form values (its rows › columns › elements), as pure functions:
 * each takes the rows and returns new rows, never changing its input, so the builder can hand
 * the result to the form in one step and the operations are tested on their own.
 */

export type FormElement = Record<string, unknown> & { type: ElementType; id: string };
export interface FormColumn {
  id: string;
  elements: FormElement[];
}
export type FormRow = Record<string, unknown> & {
  id: string;
  layout: RowLayout;
  columns: FormColumn[];
};

/** Where an element is: its row, column and place in the column. */
export interface Loc {
  row: number;
  column: number;
  index: number;
}

const clone = <T>(value: T): T => structuredClone(value);

function withColumn(
  rows: readonly FormRow[],
  row: number,
  column: number,
  change: (elements: FormElement[]) => FormElement[]
): FormRow[] {
  return rows.map((r, ri) =>
    ri !== row
      ? r
      : {
          ...r,
          columns: r.columns.map((c, ci) =>
            ci !== column ? c : { ...c, elements: change([...c.elements]) }
          )
        }
  );
}

const move = <T>(list: readonly T[], from: number, to: number): T[] => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
};

// ── Rows ──────────────────────────────────────────────────────────────────

export function addRow(rows: readonly FormRow[], layout: RowLayout, at = rows.length): FormRow[] {
  const next = [...rows];
  next.splice(at, 0, newRow(layout) as FormRow);
  return next;
}

export const removeRow = (rows: readonly FormRow[], row: number): FormRow[] =>
  rows.filter((_, i) => i !== row);

export const moveRow = (rows: readonly FormRow[], from: number, to: number): FormRow[] =>
  move(rows, from, to);

/** A copy of a row right after it, with new ids for it, its columns and its elements. */
export function duplicateRow(rows: readonly FormRow[], row: number): FormRow[] {
  const source = rows[row];
  if (!source) return [...rows];
  const copy: FormRow = {
    ...clone(source),
    id: crypto.randomUUID(),
    columns: source.columns.map((column) => ({
      id: crypto.randomUUID(),
      elements: column.elements.map((el) => ({ ...clone(el), id: crypto.randomUUID() }))
    }))
  };
  const next = [...rows];
  next.splice(row + 1, 0, copy);
  return next;
}

/**
 * A row's new layout. Columns are added empty or, when there are fewer, the elements of the
 * columns that go move to the end of the last one that stays, so nothing is lost.
 */
export function setLayout(rows: readonly FormRow[], row: number, layout: RowLayout): FormRow[] {
  return rows.map((r, i) => {
    if (i !== row) return r;
    const count = ROW_LAYOUTS[layout];
    const kept = r.columns.slice(0, count).map((c) => ({ ...c, elements: [...c.elements] }));
    const dropped = r.columns.slice(count).flatMap((c) => c.elements);
    if (dropped.length && kept.length) kept[kept.length - 1]!.elements.push(...dropped);
    while (kept.length < count) kept.push({ id: crypto.randomUUID(), elements: [] });
    return { ...r, layout, columns: kept };
  });
}

// ── Elements ──────────────────────────────────────────────────────────────

export function addElement(
  rows: readonly FormRow[],
  row: number,
  column: number,
  type: ElementType,
  at?: number
): { rows: FormRow[]; id: string } {
  const element = newElement(type) as FormElement;
  const next = withColumn(rows, row, column, (elements) => {
    elements.splice(at ?? elements.length, 0, element);
    return elements;
  });
  return { rows: next, id: element.id };
}

export const removeElement = (rows: readonly FormRow[], at: Loc): FormRow[] =>
  withColumn(rows, at.row, at.column, (elements) => elements.filter((_, i) => i !== at.index));

/** A copy of an element right after it, with a new id. */
export function duplicateElement(
  rows: readonly FormRow[],
  at: Loc
): { rows: FormRow[]; id: string | null } {
  const source = rows[at.row]?.columns[at.column]?.elements[at.index];
  if (!source) return { rows: [...rows], id: null };
  const copy = { ...clone(source), id: crypto.randomUUID() };
  return {
    rows: withColumn(rows, at.row, at.column, (elements) => {
      elements.splice(at.index + 1, 0, copy);
      return elements;
    }),
    id: copy.id
  };
}

/**
 * Moves an element to a column (another or its own), before the element at `to.index` there (the
 * end when the index is past it). Within one column the index is its place after the move.
 */
export function moveElement(rows: readonly FormRow[], from: Loc, to: Loc): FormRow[] {
  const element = rows[from.row]?.columns[from.column]?.elements[from.index];
  if (!element || !rows[to.row]?.columns[to.column]) return [...rows];
  if (from.row === to.row && from.column === to.column) {
    return withColumn(rows, from.row, from.column, (elements) =>
      move(elements, from.index, to.index)
    );
  }
  const without = removeElement(rows, from);
  return withColumn(without, to.row, to.column, (elements) => {
    elements.splice(Math.min(to.index, elements.length), 0, element);
    return elements;
  });
}

/** Where an element with this id is, or null. */
export function findElement(rows: readonly FormRow[], id: string): Loc | null {
  for (const [row, r] of rows.entries()) {
    for (const [column, c] of r.columns.entries()) {
      const index = c.elements.findIndex((el) => el.id === id);
      if (index !== -1) return { row, column, index };
    }
  }
  return null;
}
