/** How many steps back the editor keeps. */
export const HISTORY_LIMIT = 50;

/**
 * Undo and redo over snapshots of the editor's values. `record` takes the values once typing
 * has settled (the builder waits half a second); a snapshot equal to the current one is not a
 * step. Undoing then recording a new step drops what could have been redone. Snapshots are
 * compared by their JSON, so a change made and then reverted by hand is no step either.
 */
export class UndoHistory<T> {
  private past: T[] = [];
  private future: T[] = [];
  private present: T;
  private presentKey: string;

  constructor(
    present: T,
    private readonly limit = HISTORY_LIMIT
  ) {
    this.present = present;
    this.presentKey = JSON.stringify(present);
  }

  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }

  /** Takes `next` as a new step; false when it is what the history already holds. */
  record(next: T): boolean {
    const key = JSON.stringify(next);
    if (key === this.presentKey) return false;
    this.past.push(this.present);
    if (this.past.length > this.limit) this.past.shift();
    this.present = next;
    this.presentKey = key;
    this.future = [];
    return true;
  }

  /** The step before, now the current one; null with nothing to undo. */
  undo(): T | null {
    const previous = this.past.pop();
    if (previous === undefined) return null;
    this.future.push(this.present);
    this.present = previous;
    this.presentKey = JSON.stringify(previous);
    return previous;
  }

  /** The step undone last, now the current one again; null with nothing to redo. */
  redo(): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(this.present);
    this.present = next;
    this.presentKey = JSON.stringify(next);
    return next;
  }
}
