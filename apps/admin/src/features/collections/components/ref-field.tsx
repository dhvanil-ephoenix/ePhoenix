'use client';

import type { RefCollection } from '@ephoenix/content/fields';
import { useEffect, useId, useState } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { listRefOptions, type RefOption } from '../ref-options';
import { PickerBox, RefPicker } from './ref-picker';

/** Picks one row of a collection (stores its id, or null). */
export function RefField({
  label,
  description,
  required,
  collection,
  emptyLabel,
  value,
  onChange,
  error
}: {
  label: string;
  description?: string;
  required?: boolean;
  collection: RefCollection;
  emptyLabel?: string;
  value: string | null;
  onChange: (id: string | null) => void;
  error?: string;
}) {
  const [options, setOptions] = useState<RefOption[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const id = useId();

  useEffect(() => {
    let cancelled = false;
    void listRefOptions(collection).then((res) => {
      if (cancelled) return;
      if (res.ok) setOptions(res.data);
      else setLoadError(res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [collection]);

  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>
        {label}
        {required && ' *'}
      </FieldLabel>
      <RefPicker
        options={options ?? []}
        selected={value}
        none={emptyLabel ?? (required ? undefined : 'None')}
        disabled={!options}
        onPick={onChange}
        searchLabel={`Search ${label.toLowerCase()}`}
        trigger={
          <PickerBox
            id={id}
            invalid={Boolean(error)}
            label={
              value
                ? (options?.find((o) => o.id === value)?.label ??
                  (options ? 'Missing item (deleted?)' : 'Loading…'))
                : null
            }
            placeholder={options ? (emptyLabel ?? (required ? 'Choose…' : 'None')) : 'Loading…'}
          />
        }
      />
      {loadError && <p className='text-destructive text-sm'>{loadError}</p>}
      {description && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
