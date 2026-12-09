/** The bit of a TanStack form that markSaved needs. */
interface ResettableForm<T> {
  state: { values: T };
  reset: (values?: T, opts?: { keepDefaultValues?: boolean }) => void;
}

/**
 * After a successful save: what was sent becomes the form's saved state, so "Unsaved changes" and
 * the leave guard clear even when the editor does not remount (publishing an item that is already
 * live keeps its key). Edits typed while the save was in flight stay unsaved.
 *
 * The form's default values are kept: the editor passes its original values to useForm on every
 * render, and TanStack Form puts an untouched form back to new default values, so making `sent`
 * the defaults would swap in the original values on the next render (and a Save before the editor
 * remounts would store them).
 */
export function markSaved<T>(form: ResettableForm<T>, sent: T) {
  if (JSON.stringify(form.state.values) === JSON.stringify(sent))
    form.reset(sent, { keepDefaultValues: true });
}
