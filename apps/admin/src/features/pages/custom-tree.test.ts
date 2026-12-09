import { describe, expect, it } from 'vitest';
import {
  addElement,
  addRow,
  duplicateElement,
  duplicateRow,
  findElement,
  moveElement,
  moveRow,
  removeElement,
  removeRow,
  setLayout,
  type FormRow
} from './custom-tree';

const ids = (rows: FormRow[]) =>
  rows.map((row) => row.columns.map((column) => column.elements.map((el) => el.text ?? el.type)));

function sample(): FormRow[] {
  let rows = addRow([], '1-1');
  rows = addRow(rows, '1');
  const add = (row: number, column: number, text: string) => {
    const result = addElement(rows, row, column, 'heading');
    rows = result.rows;
    const el = rows[row]!.columns[column]!.elements.find((e) => e.id === result.id)!;
    el.text = text;
  };
  add(0, 0, 'A');
  add(0, 0, 'B');
  add(0, 1, 'C');
  add(1, 0, 'D');
  return rows;
}

describe('custom section tree', () => {
  it('adds rows with as many empty columns as their layout', () => {
    const rows = addRow(addRow([], '1-1-1'), '1', 0);
    expect(rows.map((r) => [r.layout, r.columns.length])).toEqual([
      ['1', 1],
      ['1-1-1', 3]
    ]);
  });

  it('moves, duplicates and removes rows without touching the input', () => {
    const rows = sample();
    const before = structuredClone(rows);
    expect(ids(moveRow(rows, 1, 0))).toEqual([[['D']], [['A', 'B'], ['C']]]);
    const copied = duplicateRow(rows, 0);
    expect(ids(copied)).toEqual([[['A', 'B'], ['C']], [['A', 'B'], ['C']], [['D']]]);
    // The copy has new ids all the way down.
    expect(copied[1]!.id).not.toBe(rows[0]!.id);
    expect(copied[1]!.columns[0]!.elements[0]!.id).not.toBe(rows[0]!.columns[0]!.elements[0]!.id);
    expect(ids(removeRow(rows, 0))).toEqual([[['D']]]);
    expect(rows).toEqual(before);
  });

  it('keeps every element when a layout loses columns', () => {
    const rows = setLayout(sample(), 0, '1');
    expect(rows[0]!.layout).toBe('1');
    expect(ids(rows)[0]).toEqual([['A', 'B', 'C']]);
    const wider = setLayout(sample(), 1, '1-1-1');
    expect(ids(wider)[1]).toEqual([['D'], [], []]);
  });

  it('moves elements within a column and between columns', () => {
    expect(
      ids(
        moveElement(sample(), { row: 0, column: 0, index: 0 }, { row: 0, column: 0, index: 1 })
      )[0]
    ).toEqual([['B', 'A'], ['C']]);
    const across = moveElement(
      sample(),
      { row: 0, column: 0, index: 1 },
      { row: 1, column: 0, index: 0 }
    );
    expect(ids(across)).toEqual([[['A'], ['C']], [['B', 'D']]]);
    // Past the end: to the end.
    const end = moveElement(
      sample(),
      { row: 0, column: 1, index: 0 },
      { row: 0, column: 0, index: 99 }
    );
    expect(ids(end)[0]).toEqual([['A', 'B', 'C'], []]);
  });

  it('duplicates and removes elements, and finds them by id', () => {
    const rows = sample();
    const copy = duplicateElement(rows, { row: 0, column: 0, index: 0 });
    expect(ids(copy.rows)[0]).toEqual([['A', 'A', 'B'], ['C']]);
    expect(findElement(copy.rows, copy.id!)).toEqual({ row: 0, column: 0, index: 1 });
    expect(ids(removeElement(rows, { row: 0, column: 1, index: 0 }))[0]).toEqual([['A', 'B'], []]);
    expect(findElement(rows, 'missing')).toBeNull();
  });
});
