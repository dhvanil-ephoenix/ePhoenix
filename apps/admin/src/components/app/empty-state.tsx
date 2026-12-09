import type { ReactNode } from 'react';
import { Icons, type Icon } from '@/components/icons';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/components/ui/empty';
import { cn } from '@/lib/utils';

/**
 * What a list shows with nothing in it. "Nothing yet" invites the first one (pass its button as
 * `action`); "No results" says the search or filter found nothing and offers to clear it.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  framed = true,
  className
}: {
  icon?: Icon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  /** A dashed frame, for an empty list; off for a whole-page message. */
  framed?: boolean;
  className?: string;
}) {
  const Glyph = icon ?? Icons.inbox;
  return (
    <Empty className={cn(framed && 'border border-dashed py-12', className)}>
      <EmptyHeader>
        <EmptyMedia variant='icon'>
          <Glyph />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description ? <EmptyDescription>{description}</EmptyDescription> : null}
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}
