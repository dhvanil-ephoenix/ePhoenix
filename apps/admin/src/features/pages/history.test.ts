import { describe, expect, it } from 'vitest';
import { UndoHistory } from './history';

describe('UndoHistory', () => {
  it('undoes and redoes steps in order', () => {
    const history = new UndoHistory({ title: 'a' });
    expect(history.canUndo).toBe(false);
    history.record({ title: 'ab' });
    history.record({ title: 'abc' });
    expect(history.undo()).toEqual({ title: 'ab' });
    expect(history.undo()).toEqual({ title: 'a' });
    expect(history.undo()).toBeNull();
    expect(history.canRedo).toBe(true);
    expect(history.redo()).toEqual({ title: 'ab' });
    expect(history.redo()).toEqual({ title: 'abc' });
    expect(history.redo()).toBeNull();
  });

  it('takes no step for values it already holds, however they were made', () => {
    const history = new UndoHistory({ sections: [{ id: 'x' }] });
    expect(history.record({ sections: [{ id: 'x' }] })).toBe(false);
    expect(history.canUndo).toBe(false);
    expect(history.record({ sections: [] })).toBe(true);
    // The undone values come back through the form; recording them then is no new step.
    const back = history.undo()!;
    expect(history.record(structuredClone(back))).toBe(false);
    expect(history.canRedo).toBe(true);
  });

  it('drops what could be redone once a new step is taken', () => {
    const history = new UndoHistory(1);
    history.record(2);
    history.undo();
    history.record(3);
    expect(history.canRedo).toBe(false);
    expect(history.undo()).toBe(1);
  });

  it('keeps only the last steps', () => {
    const history = new UndoHistory(0, 3);
    for (let n = 1; n <= 5; n++) history.record(n);
    const undone: number[] = [];
    for (let step = history.undo(); step !== null; step = history.undo()) undone.push(step);
    expect(undone).toEqual([4, 3, 2]);
  });
});
