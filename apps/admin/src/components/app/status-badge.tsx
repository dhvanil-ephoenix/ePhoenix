import type { ComponentProps } from 'react';
import type { EntryStatusInfo, StatusKey } from '@/lib/status';
import { cn } from '@/lib/utils';

/** The dot's colour per status (styles/admin-theme.css); the label keeps the text colour. */
const DOT: Record<StatusKey, string> = {
  published: 'bg-status-live',
  draft: 'bg-status-draft',
  modified: 'bg-status-changed',
  scheduled: 'bg-status-scheduled',
  deleting: 'bg-status-danger',
  hidden: 'border-status-draft border bg-transparent',
  unpublished: 'border-status-draft border bg-transparent'
};

/** Where an entry stands (lib/status.ts): a coloured dot and the word, its meaning on hover. */
export function StatusBadge({
  status,
  className,
  ...props
}: { status: EntryStatusInfo } & Omit<ComponentProps<'span'>, 'children'>) {
  return (
    <span
      data-status={status.key}
      title={status.detail}
      className={cn(
        'border-border bg-background text-foreground inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-xs font-medium whitespace-nowrap',
        className
      )}
      {...props}
    >
      <span aria-hidden='true' className={cn('size-2 rounded-full', DOT[status.key])} />
      {status.label}
    </span>
  );
}
