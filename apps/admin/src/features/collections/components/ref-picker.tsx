'use client';

import { useState, type ReactNode } from 'react';
import { Icons } from '@/components/icons';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import type { RefOption } from '../ref-options';

/**
 * A searchable list of collection rows in a popover: type to narrow it, then pick one. The
 * trigger is whatever the caller renders (a select-like box, an "Add" button).
 */
export function RefPicker({
  trigger,
  options,
  selected,
  none,
  disabled,
  onPick,
  searchLabel
}: {
  trigger: ReactNode;
  options: RefOption[];
  /** The chosen id, marked in the list. */
  selected?: string | null;
  /** A first choice that clears the value. */
  none?: string;
  disabled?: boolean;
  onPick: (id: string | null) => void;
  searchLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  const pick = (id: string | null) => {
    setOpen(false);
    setQuery('');
    onPick(id);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <PopoverTrigger disabled={disabled} render={trigger as React.ReactElement} />
      <PopoverContent align='start' className='w-80 p-0'>
        {/* The list is filtered here (by label), not by the menu's own matching. */}
        <Command shouldFilter={false}>
          <CommandInput
            aria-label={searchLabel}
            placeholder='Search…'
            value={query}
            onValueChange={setQuery}
          />
          <CommandList className='p-1'>
            <CommandEmpty>
              {q ? `Nothing matches “${query.trim()}”.` : 'Nothing to pick.'}
            </CommandEmpty>
            {none && !q ? (
              <CommandItem
                value='__none'
                data-checked={!selected || undefined}
                onSelect={() => pick(null)}
                className='text-muted-foreground'
              >
                {none}
              </CommandItem>
            ) : null}
            {shown.map((option) => (
              <CommandItem
                key={option.id}
                value={option.id}
                data-checked={option.id === selected || undefined}
                onSelect={() => pick(option.id)}
              >
                <span className='truncate'>{option.label}</span>
                {option.published ? null : (
                  <span className='text-muted-foreground flex shrink-0 items-center gap-1 text-xs'>
                    <Icons.eyeOff className='size-3' aria-hidden='true' />
                    Hidden
                  </span>
                )}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** The select-like box that opens a RefPicker. */
export function PickerBox({
  id,
  label,
  placeholder,
  invalid,
  disabled,
  ...props
}: {
  id?: string;
  label: string | null;
  placeholder: string;
  invalid?: boolean;
  disabled?: boolean;
} & React.ComponentPropsWithRef<'button'>) {
  return (
    <button
      type='button'
      id={id}
      data-invalid={invalid || undefined}
      disabled={disabled}
      className={cn(
        'border-input hover:bg-muted/50 dark:bg-input/30 flex h-8 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-left text-sm transition-colors',
        'focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:outline-none disabled:opacity-60',
        'data-invalid:border-destructive'
      )}
      {...props}
    >
      <span className={cn('truncate', !label && 'text-muted-foreground')}>
        {label ?? placeholder}
      </span>
      <Icons.chevronsUpDown className='text-muted-foreground size-4 shrink-0' aria-hidden='true' />
    </button>
  );
}
