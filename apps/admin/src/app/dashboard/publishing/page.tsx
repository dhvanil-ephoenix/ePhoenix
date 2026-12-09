import Link from 'next/link';
import PageContainer from '@/components/layout/page-container';
import { SimplePagination } from '@/components/simple-pagination';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { RestoreVersionButtons } from '@/features/history/components/history-panel';
import { listRecentVersions, type Cursor } from '@/features/history/core';
import {
  canRestore,
  cursorFrom,
  cursorQuery,
  entityName,
  eventLabel,
  timeAgo
} from '@/features/history/labels';
import { QueueTable, type QueueItem } from '@/features/publishing/components/queue-table';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { pageParam } from '@/lib/page-params';
import { pastEnd } from '@/lib/page-range';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Publishing' };

const TABS = { queue: 'Waiting to publish', history: 'History' } as const;
type Tab = keyof typeof TABS;
const PAGE_SIZE = 25;

type Supabase = Awaited<ReturnType<typeof requireAdmin>>['supabase'];

export default async function PublishingPage({
  searchParams
}: {
  searchParams: Promise<{ tab?: string; page?: string; before?: string; before_id?: string }>;
}) {
  const params = await searchParams;
  const tab: Tab = params.tab === 'history' ? 'history' : 'queue';
  const page = pageParam(params.page);
  const { supabase } = await requireAdmin();
  const href = (p: number) => `/dashboard/publishing?tab=${tab}&page=${p}`;

  return (
    <PageContainer
      pageTitle='Publishing'
      pageDescription='Every change waits here as a draft until it is published, now or at a scheduled time.'
    >
      <nav className='mb-4 flex gap-1 border-b' aria-label='Publishing views'>
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <Link
            key={key}
            href={`/dashboard/publishing?tab=${key}`}
            aria-current={key === tab ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm',
              key === tab
                ? 'border-primary font-medium'
                : 'text-muted-foreground border-transparent'
            )}
          >
            {TABS[key]}
          </Link>
        ))}
      </nav>
      {tab === 'queue'
        ? await queueSection(supabase, page, href)
        : await historySection(supabase, cursorFrom(params))}
    </PageContainer>
  );
}

async function queueSection(supabase: Supabase, page: number, href: (p: number) => string) {
  const from = (page - 1) * PAGE_SIZE;
  const {
    data: rows,
    error,
    count: rowCount
  } = await supabase
    .from('publish_queue')
    .select('id, entity_type, entity_key, label, status, publish_at, updated_at, error', {
      count: 'exact'
    })
    .in('status', ['draft', 'scheduled'])
    .order('updated_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  // A page number past the end is an empty page, not an error.
  const past = pastEnd(error);
  if (error && !past) throw error;
  const data = past ? [] : (rows ?? []);
  const count = past ? past.total : rowCount;
  if (data.length === 0) {
    return (
      <Empty className='border'>
        <EmptyHeader>
          <EmptyTitle>Nothing waiting</EmptyTitle>
          <EmptyDescription>Saved drafts and scheduled changes appear here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const items: QueueItem[] = data.map((item) => {
    const entity = entityName(item.entity_type, item.entity_key, item.label);
    return {
      id: item.id,
      name: entity.text,
      href: entity.href ?? null,
      status: item.status as 'draft' | 'scheduled',
      publishAt: item.publish_at,
      updatedAt: item.updated_at,
      error: item.error
    };
  });
  return (
    <>
      <QueueTable items={items} now={new Date().toISOString()} />
      <SimplePagination page={page} pageCount={Math.ceil((count ?? 0) / PAGE_SIZE)} href={href} />
    </>
  );
}

/** Every version of every item, newest first: who, what happened, and restore. */
async function historySection(supabase: Supabase, before: Cursor | null) {
  const rows = await listRecentVersions(supabase, { limit: PAGE_SIZE + 1, before });
  const versions = rows.slice(0, PAGE_SIZE);
  const older = rows.length > PAGE_SIZE ? versions[versions.length - 1] : null;
  if (versions.length === 0) {
    return (
      <Empty className='border'>
        <EmptyHeader>
          <EmptyTitle>No history yet</EmptyTitle>
          <EmptyDescription>
            Every saved version is kept here and can be compared and restored.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  // On the first page, an item's first row is its newest version: its current state.
  const seen = new Set<string>();
  const now = new Date();
  return (
    <>
      <div className='rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>Version</TableHead>
              <TableHead>By</TableHead>
              <TableHead>When</TableHead>
              <TableHead className='text-right'>Restore</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {versions.map((rev) => {
              const entity = entityName(rev.entity_type, rev.entity_key, rev.label);
              const itemKey = `${rev.entity_type}:${rev.entity_key}`;
              const current = before === null && !seen.has(itemKey);
              seen.add(itemKey);
              const restorable = rev.entity_type !== 'redirect' && canRestore(rev, current ? 0 : 1);
              return (
                <TableRow key={rev.id}>
                  <TableCell className='whitespace-normal'>
                    {entity.href ? (
                      <Link
                        href={entity.href}
                        className='font-medium underline-offset-4 hover:underline'
                      >
                        {entity.text}
                      </Link>
                    ) : (
                      <span className='font-medium'>{entity.text}</span>
                    )}
                  </TableCell>
                  <TableCell className='whitespace-nowrap'>
                    <Badge variant='outline'>
                      v{rev.seq} · {eventLabel(rev.event)}
                    </Badge>
                  </TableCell>
                  <TableCell className='whitespace-normal'>
                    {rev.via === 'schedule' ? 'On schedule' : (rev.created_by_name ?? 'someone')}
                  </TableCell>
                  <TableCell className='whitespace-nowrap' title={formatDateTime(rev.created_at)}>
                    {timeAgo(rev.created_at, now)}
                  </TableCell>
                  <TableCell>
                    {restorable && (
                      <RestoreVersionButtons
                        versionId={rev.id}
                        label={entity.text}
                        media={rev.entity_type === 'media'}
                      />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {(before || older) && (
        <div className='mt-4 flex gap-2'>
          {before && (
            <Button
              variant='outline'
              size='sm'
              nativeButton={false}
              render={
                <Link href='/dashboard/publishing?tab=history' aria-label='Newest versions' />
              }
            >
              Newest
            </Button>
          )}
          {older && (
            <Button
              variant='outline'
              size='sm'
              nativeButton={false}
              render={
                <Link
                  href={`/dashboard/publishing?tab=history&${cursorQuery(older)}`}
                  aria-label='Older versions'
                />
              }
            >
              Older
            </Button>
          )}
        </div>
      )}
    </>
  );
}
