'use client';

import { createFormHookContexts } from '@tanstack/react-form';
import { useIssueMessages } from './form-issues';

export const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

/**
 * The doc's "touched + invalid" check, shared by every field component:
 * errors surface after the user interacts with a field or a submit paints it.
 * A field the editor's failed save listed is invalid too, even one that only
 * appeared after the save (a section or tab opened, an item unfolded).
 */
export function useFieldInvalid() {
  const field = useFieldContext();
  const listed = useIssueMessages(field.name);
  return (field.state.meta.isTouched && !field.state.meta.isValid) || listed.length > 0;
}

/** The field's errors to show: its own, or what the editor's failed save listed for it. */
export function useFieldErrors(): Array<{ message?: string } | undefined> {
  const field = useFieldContext();
  const listed = useIssueMessages(field.name);
  const own = field.state.meta.errors as Array<{ message?: string } | undefined>;
  return own.length ? own : listed.map((message) => ({ message }));
}

/** Props every field component shares. */
export type BaseFieldProps = {
  label: string;
  description?: string;
  /** Appends ' *' to the label. Purely visual — rules live in the schema. */
  required?: boolean;
};
