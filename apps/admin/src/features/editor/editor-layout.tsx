'use client';

import type { ReactNode } from 'react';
import { formatDateTime } from '@/lib/format';
import type { DraftInfo } from '@/lib/publishing';
import { cn } from '@/lib/utils';
import { statusOf } from '@/lib/status';
import { EntryStatus } from './entry-status';

/**
 * The edit screen: the header across the top, the entry's fields in the
 * main column and its side panel (status, address, search, outline) on the right. The preview of
 * a sectioned page opens in its own tab (the device preview), so the fields keep the width.
 */
export function EditorLayout({
  header,
  children,
  panel
}: {
  header: ReactNode;
  children: ReactNode;
  panel: ReactNode;
}) {
  return (
    <div className='grid gap-6'>
      {header}
      <div className='grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]'>
        <div className='grid min-w-0 content-start gap-6'>{children}</div>
        <aside aria-label='Entry details' className='grid min-w-0 content-start gap-4'>
          {panel}
        </aside>
      </div>
    </div>
  );
}

/** One card of the side panel. */
export function PanelCard({
  id,
  title,
  action,
  children,
  className
}: {
  /** An anchor, for a section list that links to it. */
  id?: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-label={title}
      className={cn('bg-card scroll-mt-40 overflow-hidden rounded-lg border', className)}
    >
      <div className='flex min-h-10 items-center justify-between gap-2 border-b px-3 py-2'>
        <h2 className='text-muted-foreground text-xs font-medium'>{title}</h2>
        {action}
      </div>
      <div className='grid grid-cols-[minmax(0,1fr)] gap-3 p-3 text-sm'>{children}</div>
    </section>
  );
}

/** The side panel card title for the fields it holds ("Address and search"). */
export function sidePanelTitle(names: readonly string[]): string {
  const parts = [
    names.some((n) => n === 'path' || n === 'slug') ? 'Address' : null,
    names.includes('seo') ? 'search' : null,
    names.some((n) => n === 'sort' || n === 'published') ? 'listing' : null
  ].filter((part): part is string => part !== null);
  if (!parts.length) return 'Details';
  const text =
    parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]!;
  return text[0]!.toUpperCase() + text.slice(1);
}

/** The "Entry" card: where the entry stands and when it was last saved. */
export function EntryCard({
  isLive,
  draft,
  children
}: {
  isLive: boolean;
  draft: DraftInfo | null;
  children?: ReactNode;
}) {
  const state = statusOf({ isLive, draft });
  return (
    <PanelCard title='Entry'>
      <div className='flex items-center justify-between gap-2'>
        <span className='text-muted-foreground'>Status</span>
        <EntryStatus isLive={isLive} draft={draft} />
      </div>
      <p className='text-muted-foreground text-xs'>{state.detail}</p>
      {draft ? (
        <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs'>
          <dt className='text-muted-foreground'>Last saved</dt>
          <dd className='text-right'>{formatDateTime(draft.updatedAt)}</dd>
          {draft.updatedClient ? (
            <>
              <dt className='text-muted-foreground'>Via</dt>
              <dd className='truncate text-right'>{draft.updatedClient}</dd>
            </>
          ) : null}
        </dl>
      ) : null}
      {children}
    </PanelCard>
  );
}
