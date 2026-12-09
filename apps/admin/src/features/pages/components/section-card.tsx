'use client';

import type { DragEvent, ReactNode } from 'react';
import { IconTile } from '@/components/app/icon-tile';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { ComponentMeta } from '../block-meta';

/**
 * One section in the builder, as a card: a header with its type, a summary of
 * its content and its actions (Duplicate, Hide, Delete on hover or focus; Move and Save as
 * template in the ⋯ menu), and its fields when open. Dragging the grip reorders; the menu's Move
 * items are the keyboard path.
 */
export function SectionCard({
  id,
  index,
  count,
  label,
  meta,
  summary,
  chips = [],
  hidden,
  invalid = false,
  expanded,
  dragging,
  canDuplicate,
  onToggle,
  onMove,
  onToggleHidden,
  onDuplicate,
  onDelete,
  onSaveAsTemplate,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  extra,
  children
}: {
  id: string;
  index: number;
  count: number;
  label: string;
  meta: ComponentMeta;
  summary: string | null;
  /** The section's design choices at a glance ("Dark", "Carousel", "# Industries"). */
  chips?: readonly string[];
  hidden: boolean;
  /** Something in it needs fixing (a save failed). */
  invalid?: boolean;
  expanded: boolean;
  dragging: boolean;
  canDuplicate: boolean;
  onToggle: () => void;
  onMove: (to: number) => void;
  onToggleHidden: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSaveAsTemplate?: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
  /** Shown under the header (the template name form). */
  extra?: ReactNode;
  children: ReactNode;
}) {
  const BlockIcon = meta.icon;
  const n = index + 1;
  return (
    // Drag and drop is a pointer shortcut; the menu's Move items are the keyboard path.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <li
      data-field={`sections[${index}]`}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={cn(
        'group/section bg-card rounded-xl border transition-shadow',
        expanded && 'border-primary/30 shadow-sm',
        invalid && 'border-destructive/60',
        hidden && 'opacity-60',
        dragging && 'ring-primary ring-2'
      )}
    >
      <div className='flex items-center gap-1.5 py-2 pr-2 pl-1'>
        <span
          draggable
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            onDragStart();
          }}
          onDragEnd={onDragEnd}
          className='text-muted-foreground hover:text-foreground cursor-grab rounded p-1'
          title='Drag to reorder'
          aria-hidden='true'
        >
          <Icons.gripVertical className='size-4' />
        </span>
        <button
          type='button'
          className='flex min-w-0 flex-1 items-center gap-3 rounded-md py-0.5 text-left focus-visible:outline-2'
          aria-expanded={expanded}
          aria-controls={`section-${id}`}
          onClick={onToggle}
        >
          <IconTile color={meta.color} icon={<BlockIcon className='size-4' />} />
          <span className='grid min-w-0'>
            <span className='truncate text-sm font-medium'>
              <span className='text-muted-foreground mr-1 tabular-nums'>{n}.</span> {label}
            </span>
            {summary ? (
              <span className='text-muted-foreground truncate text-xs'>{summary}</span>
            ) : null}
          </span>
        </button>
        {chips.length ? (
          <span className='hidden shrink-0 items-center gap-1 lg:flex'>
            {chips.map((chip) => (
              <Badge key={chip} variant='secondary' className='font-normal'>
                {chip}
              </Badge>
            ))}
          </span>
        ) : null}
        {invalid ? (
          <span className='text-destructive flex shrink-0 items-center gap-1 text-xs font-medium'>
            <Icons.alertCircle className='size-3.5' aria-hidden='true' />
            Needs fixing
          </span>
        ) : null}
        {hidden ? (
          <Badge variant='outline' className='text-muted-foreground font-normal'>
            Hidden
          </Badge>
        ) : null}
        <div className='flex items-center gap-0.5 opacity-0 transition-opacity group-focus-within/section:opacity-100 group-hover/section:opacity-100 [@media(hover:none)]:opacity-100'>
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            aria-label={`Duplicate section ${n}`}
            title='Duplicate'
            disabled={!canDuplicate}
            onClick={onDuplicate}
          >
            <Icons.copy className='size-4' />
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            aria-label={hidden ? `Show section ${n}` : `Hide section ${n}`}
            aria-pressed={hidden}
            title={hidden ? 'Show on the page' : 'Hide from the page'}
            onClick={onToggleHidden}
          >
            {hidden ? <Icons.eye className='size-4' /> : <Icons.eyeOff className='size-4' />}
          </Button>
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            className='hover:text-destructive'
            aria-label={`Delete section ${n}`}
            title='Delete'
            onClick={onDelete}
          >
            <Icons.trash className='size-4' />
          </Button>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                aria-label={`More actions for section ${n}`}
              />
            }
          >
            <Icons.moreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-56'>
            <DropdownMenuItem disabled={index === 0} onClick={() => onMove(index - 1)}>
              <Icons.arrowUp />
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === count - 1} onClick={() => onMove(index + 1)}>
              <Icons.arrowDown />
              Move down
            </DropdownMenuItem>
            {onSaveAsTemplate ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onSaveAsTemplate}>
                  <Icons.template />
                  Save as a template…
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
        <Icons.chevronDown
          aria-hidden='true'
          className={cn(
            'text-muted-foreground size-4 shrink-0 transition-transform',
            expanded && 'rotate-180'
          )}
        />
      </div>
      {extra}
      {expanded ? (
        <div id={`section-${id}`} className='border-t p-4'>
          {children}
        </div>
      ) : null}
    </li>
  );
}
