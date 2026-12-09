'use client';

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import {
  useFieldContext,
  useFieldErrors,
  useFieldInvalid,
  type BaseFieldProps
} from '@/lib/form-context';

export function SelectField({
  label,
  description,
  required,
  placeholder = 'Select',
  options,
  clearLabel
}: BaseFieldProps & {
  placeholder?: string;
  options: { value: string; label: string; disabled?: boolean }[];
  /**
   * For an optional select: the label of a first choice that clears it back to empty (stored as
   * '' in the form, null once saved), shown in the trigger while nothing is chosen.
   */
  clearLabel?: string;
}) {
  const field = useFieldContext<string>();
  const isInvalid = useFieldInvalid();
  const errors = useFieldErrors();

  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>
        {label}
        {required && ' *'}
      </FieldLabel>
      <Select
        name={field.name}
        // The labels, so the trigger shows the chosen option's label rather than its stored value.
        items={clearLabel ? [{ value: null, label: clearLabel }, ...options] : options}
        value={clearLabel && !field.state.value ? null : field.state.value}
        onValueChange={(value) => field.handleChange((value as string | null) ?? '')}
      >
        <SelectTrigger
          id={field.name}
          className='w-full'
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? `${field.name}-error` : undefined}
        >
          <SelectValue placeholder={clearLabel ?? placeholder} />
        </SelectTrigger>
        <SelectContent>
          {clearLabel ? <SelectItem value={null}>{clearLabel}</SelectItem> : null}
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description && <FieldDescription>{description}</FieldDescription>}
      {isInvalid && <FieldError id={`${field.name}-error`} errors={errors} />}
    </Field>
  );
}
