'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { StatusBadge } from '@/components/app/status-badge';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { bulkSummary } from '@/features/lists/options';
import { formatDateTime, timeAgo } from '@/lib/format';
import { publishNow } from '../actions';
import { QueueRowActions } from './queue-actions';

export interface QueueItem {
  id: string;
  name: string;
  href: string | null;
  status: 'draft' | 'scheduled';
  publishAt: string | null;
  updatedAt: string;
  error: string | null;
}

/** The drafts waiting to be published: each with its own actions, or several published at once. */
export function QueueTable({ items, now }: { items: QueueItem[]; now: string }) {
  const router = useRouter();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [busy, start] = useTransition();
  const picked = items.filter((item) => selected.has(item.id));
  const allPicked = items.length > 0 && picked.length === items.length;
  const nowDate = new Date(now);

  const publishPicked = () =>
    start(async () => {
      const results = [];
      for (const item of picked) results.push(await publishNow(item.id));
      const summary = bulkSummary('Published', results);
      (summary.ok ? toast.success : toast.error)(summary.message);
      setSelected(new Set());
      router.refresh();
    });

  return (
    <div className='grid gap-3'>
      {picked.length > 0 ? (
        <div
          role='toolbar'
          aria-label='Selected changes'
          className='bg-muted/60 flex flex-wrap items-center gap-2 rounded-md border px-3 py-1.5 text-sm'
        >
          <span className='font-medium'>{picked.length} selected</span>
          <Button size='sm' disabled={busy} onClick={() => setAsking(true)}>
            <Icons.send />
            Publish {picked.length}
          </Button>
          <Button
            size='sm'
            variant='ghost'
            className='ml-auto'
            onClick={() => setSelected(new Set())}
          >
            Clear selection
          </Button>
        </div>
      ) : null}
      <div className='overflow-hidden rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow className='hover:bg-transparent'>
              <TableHead className='w-9 pr-0'>
                <Checkbox
                  checked={allPicked}
                  indeterminate={picked.length > 0 && !allPicked}
                  onCheckedChange={(checked) =>
                    setSelected(checked ? new Set(items.map((i) => i.id)) : new Set())
                  }
                  aria-label='Select every change on this page'
                />
              </TableHead>
              <TableHead>Change</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className='hidden sm:table-cell'>Saved</TableHead>
              <TableHead className='text-right'>
                <span className='sr-only'>Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id} data-state={selected.has(item.id) ? 'selected' : undefined}>
                <TableCell className='pr-0'>
                  <Checkbox
                    checked={selected.has(item.id)}
                    onCheckedChange={(checked) =>
                      setSelected((current) => {
                        const next = new Set(current);
                        if (checked) next.add(item.id);
                        else next.delete(item.id);
                        return next;
                      })
                    }
                    aria-label={`Select ${item.name}`}
                  />
                </TableCell>
                <TableCell>
                  {item.href ? (
                    <Link href={item.href} className='font-medium hover:underline'>
                      {item.name}
                    </Link>
                  ) : (
                    <span className='font-medium'>{item.name}</span>
                  )}
                  {item.error ? (
                    <div className='text-destructive mt-1 text-xs'>{item.error}</div>
                  ) : null}
                </TableCell>
                <TableCell>
                  <StatusBadge
                    status={
                      item.status === 'scheduled'
                        ? {
                            key: 'scheduled',
                            label: `Scheduled · ${formatDateTime(item.publishAt)}`,
                            detail: 'Publishes itself at this time.'
                          }
                        : { key: 'draft', label: 'Draft', detail: 'Saved, not published yet.' }
                    }
                  />
                </TableCell>
                <TableCell
                  className='text-muted-foreground hidden whitespace-nowrap sm:table-cell'
                  title={formatDateTime(item.updatedAt)}
                >
                  {timeAgo(item.updatedAt, nowDate)}
                </TableCell>
                <TableCell>
                  <QueueRowActions
                    id={item.id}
                    status={item.status}
                    name={item.name}
                    publishAt={item.publishAt}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Publish ${picked.length} ${picked.length === 1 ? 'change' : 'changes'} now?`}
        confirmLabel='Publish'
        busy={busy}
        onConfirm={publishPicked}
      >
        The site shows them within a moment. Scheduled ones are published now instead.
      </ConfirmDialog>
    </div>
  );
}
