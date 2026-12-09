'use client';

import type { RefCollection } from '@ephoenix/content/fields';
import { useEffect, useId, useState } from 'react';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { listRefOptions, type RefOption } from '../ref-options';
import { RefPicker } from './ref-picker';

/**
 * Ordered picker for collection rows (logos, stats, testimonials, FAQs,
 * team). Stores the ids in the order shown; the site keeps that order.
 */
export function RefsField({
  label,
  description,
  required,
  collection,
  emptyHint,
  maxItems,
  value,
  onChange,
  error
}: {
  label: string;
  description?: string;
  required?: boolean;
  collection: RefCollection;
  emptyHint?: string;
  maxItems?: number;
  value: string[];
  onChange: (ids: string[]) => void;
  error?: string;
}) {
  const [options, setOptions] = useState<RefOption[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const labelId = useId();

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

  const byId = new Map((options ?? []).map((o) => [o.id, o]));
  const available = (options ?? []).filter((o) => !value.includes(o.id));
  const full = maxItems !== undefined && value.length >= maxItems;

  const move = (from: number, to: number) => {
    const next = value.slice();
    const [item] = next.splice(from, 1);
    if (item) next.splice(to, 0, item);
    onChange(next);
  };

  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel id={labelId}>
        {label}
        {required && ' *'}
      </FieldLabel>
      {value.length ? (
        <ol aria-labelledby={labelId} className='grid gap-1'>
          {value.map((id, i) => {
            const option = byId.get(id);
            const name = option?.label ?? 'item';
            return (
              <li
                key={id}
                className='bg-card flex items-center gap-1 rounded-md border py-0.5 pr-0.5 pl-2 text-sm'
              >
                <span className='text-muted-foreground w-6 tabular-nums'>{i + 1}.</span>
                <span className='min-w-0 flex-1 truncate'>
                  {option?.label ?? (options ? 'Missing item (deleted?)' : 'Loading…')}
                </span>
                {option && !option.published && (
                  <Badge variant='outline' className='text-muted-foreground font-normal'>
                    Hidden
                  </Badge>
                )}
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  aria-label={`Move ${name} up`}
                  disabled={i === 0}
                  onClick={() => move(i, i - 1)}
                >
                  <Icons.arrowUp className='size-4' />
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  aria-label={`Move ${name} down`}
                  disabled={i === value.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <Icons.arrowDown className='size-4' />
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  className='hover:text-destructive'
                  aria-label={`Remove ${name}`}
                  onClick={() => onChange(value.filter((x) => x !== id))}
                >
                  <Icons.close className='size-4' />
                </Button>
              </li>
            );
          })}
        </ol>
      ) : null}
      {value.length === 0 && emptyHint && (
        <p className='text-muted-foreground text-sm'>{emptyHint}</p>
      )}
      <RefPicker
        options={available}
        disabled={!options || full || available.length === 0}
        onPick={(id) => {
          if (id) onChange([...value, id]);
        }}
        searchLabel={`Search ${label.toLowerCase()}`}
        trigger={
          <button
            type='button'
            aria-label={`Add to ${label.toLowerCase()}`}
            className='text-muted-foreground hover:border-primary/60 hover:text-foreground flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed px-3 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-50'
          >
            <Icons.add className='size-4' aria-hidden='true' />
            {!options
              ? 'Loading…'
              : full
                ? `At most ${maxItems}`
                : available.length
                  ? `Add ${label.toLowerCase()}`
                  : 'Nothing left to add'}
          </button>
        }
      />
      {loadError && <p className='text-destructive text-sm'>{loadError}</p>}
      {description && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
