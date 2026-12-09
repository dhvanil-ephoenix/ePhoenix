'use client';

import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useFieldContext, type BaseFieldProps } from '@/lib/form-context';

/**
 * A single choice from a few short options as a row of buttons (a section's background, spacing
 * or layout). An optional field's first button is its empty choice (stored as '' in the form,
 * null once saved), such as "Auto" or "As designed"; choosing the selected button again clears it.
 */
export function SegmentedField({
  label,
  description,
  required,
  options,
  clearLabel
}: BaseFieldProps & {
  options: { value: string; label: string }[];
  clearLabel?: string;
}) {
  const field = useFieldContext<string>();
  const labelId = `${field.name}-label`;
  const value = field.state.value || '';
  const items = clearLabel ? [{ value: '', label: clearLabel }, ...options] : options;

  return (
    <Field>
      <FieldLabel id={labelId}>
        {label}
        {required && ' *'}
      </FieldLabel>
      <ToggleGroup
        variant='outline'
        size='sm'
        spacing={0}
        aria-labelledby={labelId}
        className='flex-wrap'
        value={[value]}
        onValueChange={(next) => field.handleChange(next[0] ?? '')}
      >
        {items.map((item) => (
          <ToggleGroupItem key={item.value || 'empty'} value={item.value}>
            {item.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  );
}
