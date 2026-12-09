import Link from 'next/link';
import PageContainer from '@/components/layout/page-container';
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
import { listChangesets, listDeleted } from '@/features/history/core';
import {
  CHANGESET_STATUS,
  cursorFrom,
  cursorQuery,
  entityName,
  timeAgo
} from '@/features/history/labels';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';

export const metadata = { title: 'Changes' };

const PAGE_SIZE = 25;

export default async function ChangesPage({
  searchParams
}: {
  searchParams: Promise<{ before?: string; before_id?: string }>;
}) {
  const params = await searchParams;
  const { supabase } = await requireAdmin();
  const before = cursorFrom(params);
  const [rows, deleted] = await Promise.all([
    listChangesets(supabase, { limit: PAGE_SIZE + 1, before }),
    before ? Promise.resolve([]) : listDeleted(supabase, { limit: 100 })
  ]);
  const changesets = rows.slice(0, PAGE_SIZE);
  const older = rows.length > PAGE_SIZE ? changesets[changesets.length - 1] : null;
  const now = new Date();

  return (
    <PageContainer
      pageTitle='Changes'
      pageDescription='Batches of changes made for one task, by an editor or an AI agent. Open one to compare and revert it.'
    >
      <section aria-labelledby='changesets-title' className='grid gap-3'>
        <h2 id='changesets-title' className='text-base font-semibold'>
          Changesets
        </h2>
        {changesets.length === 0 ? (
          <Empty className='border'>
            <EmptyHeader>
              <EmptyTitle>No changesets yet</EmptyTitle>
              <EmptyDescription>
                When an AI agent works on the site, each task it does appears here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className='rounded-md border'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Changeset</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className='text-right'>Items</TableHead>
                  <TableHead>When</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {changesets.map((cs) => (
                  <TableRow key={cs.id}>
                    <TableCell className='whitespace-normal'>
                      <Link
                        href={`/dashboard/changes/${cs.id}`}
                        className='font-medium underline-offset-4 hover:underline'
                      >
                        {cs.title}
                      </Link>
                    </TableCell>
                    <TableCell className='whitespace-normal'>
                      {cs.created_by_name ?? 'someone'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={cs.status === 'reverted' ? 'outline' : 'secondary'}>
                        {CHANGESET_STATUS[cs.status] ?? cs.status}
                      </Badge>
                      {cs.reverts && (
                        <Badge variant='outline' className='ml-1'>
                          A revert
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {cs.items}
                      <span className='text-muted-foreground'>
                        {' '}
                        ({cs.changes} {cs.changes === 1 ? 'change' : 'changes'})
                      </span>
                    </TableCell>
                    <TableCell title={formatDateTime(cs.created_at)}>
                      {timeAgo(cs.created_at, now)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {(before || older) && (
          <div className='flex gap-2'>
            {before && (
              <Button
                variant='outline'
                size='sm'
                nativeButton={false}
                render={<Link href='/dashboard/changes' aria-label='Newest changesets' />}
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
                    href={`/dashboard/changes?${cursorQuery(older)}`}
                    aria-label='Older changesets'
                  />
                }
              >
                Older
              </Button>
            )}
          </div>
        )}
      </section>

      {!before && (
        <section aria-labelledby='deleted-title' className='mt-8 grid gap-3'>
          <h2 id='deleted-title' className='text-base font-semibold'>
            Recently deleted
          </h2>
          {deleted.length === 0 ? (
            <p className='text-muted-foreground text-sm'>Nothing deleted that can be restored.</p>
          ) : (
            <div className='rounded-md border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead>Deleted by</TableHead>
                    <TableHead>When</TableHead>
                    <TableHead className='text-right'>Restore</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deleted.map((row) => {
                    const entity = entityName(row.entity_type, row.entity_key, row.label);
                    return (
                      <TableRow key={row.revision_id}>
                        <TableCell className='font-medium whitespace-normal'>
                          {entity.text}
                        </TableCell>
                        <TableCell className='whitespace-normal'>
                          {row.deleted_by_name ?? 'someone'}
                        </TableCell>
                        <TableCell title={formatDateTime(row.deleted_at)}>
                          {timeAgo(row.deleted_at, now)}
                        </TableCell>
                        <TableCell>
                          <RestoreVersionButtons
                            versionId={row.revision_id}
                            label={entity.text}
                            media={row.entity_type === 'media'}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      )}
    </PageContainer>
  );
}
