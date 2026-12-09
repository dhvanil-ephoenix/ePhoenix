'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { EmptyState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/status-badge';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  bulkSummary,
  LIST_STATUSES,
  PAGE_SIZES,
  type EntityRow,
  type ListParams,
  type SortColumn
} from '@/features/lists/options';
import { deleteEntity, discardDraft, publishNow } from '@/features/publishing/actions';
import type { EditableKind } from '@/features/publishing/entities';
import { formatDateTime, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';

const STATUS_VALUES = LIST_STATUSES.map((s) => s.value);

type Confirm =
  | { kind: 'discard'; rows: EntityRow[] }
  | { kind: 'delete'; rows: EntityRow[] }
  | null;

/**
 * A list of pages, catalogue items or collection items, with the whole state in the URL: search
 * as you type, a Status filter, sorting by column, page size and paging. A row opens its record;
 * its ⋯ menu publishes, discards or deletes (asking first); selected rows do the same in bulk.
 */
export function EntityTable({
  kind,
  rows,
  total,
  params,
  titleLabel,
  detailLabel,
  showThumbs,
  icon,
  noun,
  siteUrl,
  now,
  createAction
}: {
  kind: EditableKind;
  rows: EntityRow[];
  total: number;
  params: ListParams;
  /** The first column's heading ("Page", "Question"). */
  titleLabel: string;
  /** The second column's heading ("Path", "Slug"), or null for none. */
  detailLabel: string | null;
  showThumbs: boolean;
  /** The kind's sidebar icon, for its empty state. */
  icon: keyof typeof Icons;
  noun: { one: string; many: string };
  siteUrl: string | null;
  /** The server's clock, so "5 min ago" reads the same before and after hydration. */
  now: string;
  /** The "New …" button, offered again when the list is empty. */
  createAction?: ReactNode;
}) {
  const router = useRouter();
  const [loading, startTransition] = useTransition();
  const [, setUrl] = useQueryStates(
    {
      q: parseAsString.withDefault(''),
      status: parseAsStringLiteral(STATUS_VALUES).withDefault('all'),
      sort: parseAsString,
      page: parseAsInteger.withDefault(1),
      per: parseAsInteger.withDefault(25)
    },
    { shallow: false, clearOnDefault: true, startTransition }
  );

  // Search as you type, a moment after typing stops.
  const [text, setText] = useState(params.q);
  const typed = useRef(params.q);
  useEffect(() => {
    if (text === typed.current) return;
    const timer = window.setTimeout(() => {
      typed.current = text;
      void setUrl({ q: text.trim() || null, page: null }, { history: 'replace' });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text, setUrl]);

  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, startBusy] = useTransition();
  const shownKeys = rows.map((r) => r.key);
  const picked = rows.filter((r) => selected.has(r.key));
  const allPicked = rows.length > 0 && picked.length === rows.length;

  const pageCount = Math.max(1, Math.ceil(total / params.per));
  const filtered = params.q !== '' || params.status !== 'all';
  const statusLabel = LIST_STATUSES.find((s) => s.value === params.status)?.label ?? 'All';
  const nowDate = new Date(now);

  const toggleSort = (column: SortColumn) => {
    const next =
      params.sort === column ? `-${column}` : params.sort === `-${column}` ? null : column;
    void setUrl({ sort: next, page: null });
  };

  const publish = (targets: EntityRow[]) =>
    startBusy(async () => {
      const results = [];
      for (const row of targets) {
        if (row.queueId) results.push(await publishNow(row.queueId));
      }
      const summary = bulkSummary('Published', results);
      (summary.ok ? toast.success : toast.error)(summary.message);
      setSelected(new Set());
      router.refresh();
    });

  const discard = (targets: EntityRow[]) =>
    startBusy(async () => {
      for (const row of targets) {
        if (!row.queueId) continue;
        const res = await discardDraft(row.queueId);
        if (!res.ok) return void toast.error(res.error);
      }
      toast.success(targets.length === 1 ? 'Draft discarded.' : 'Drafts discarded.');
      setSelected(new Set());
      router.refresh();
    });

  const remove = (targets: EntityRow[]) =>
    startBusy(async () => {
      const results = [];
      for (const row of targets) results.push(await deleteEntity(kind, row.key));
      const summary = bulkSummary('Deleted', results);
      (summary.ok ? toast.success : toast.error)(
        summary.ok
          ? `${summary.message} Restore from Changes if you need them again.`
          : summary.message
      );
      setSelected(new Set());
      router.refresh();
    });

  const openRow = (e: React.MouseEvent, row: EntityRow) => {
    // Clicks on the row's own controls (checkbox, link, menu) do their own thing.
    if ((e.target as HTMLElement).closest('a, button, input, [role="checkbox"], [role="menu"]'))
      return;
    if (window.getSelection()?.toString()) return;
    if (e.metaKey || e.ctrlKey) window.open(row.url, '_blank');
    else router.push(row.url);
  };

  return (
    <div className='grid gap-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <div className='relative w-full sm:w-72'>
          <Icons.search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2' />
          <Input
            type='search'
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label={`Search ${noun.many}`}
            placeholder={`Search ${noun.many}…`}
            className='pl-8'
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant='outline'
                className={cn(params.status !== 'all' && 'border-primary/50')}
              />
            }
          >
            <Icons.adjustments />
            Status{params.status !== 'all' ? `: ${statusLabel}` : ''}
          </DropdownMenuTrigger>
          <DropdownMenuContent align='start' className='w-56'>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Show</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={params.status}
                onValueChange={(value) =>
                  void setUrl({
                    status: value === 'all' ? null : (value as typeof params.status),
                    page: null
                  })
                }
              >
                {LIST_STATUSES.map((s) => (
                  <DropdownMenuRadioItem key={s.value} value={s.value}>
                    {s.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {filtered ? (
          <Button
            variant='ghost'
            onClick={() => {
              typed.current = '';
              setText('');
              void setUrl({ q: null, status: null, page: null });
            }}
          >
            Clear
          </Button>
        ) : null}
        <span className='text-muted-foreground ml-auto text-sm tabular-nums' aria-live='polite'>
          {loading ? 'Loading…' : `${total} ${total === 1 ? noun.one : noun.many}`}
        </span>
      </div>

      {picked.length > 0 ? (
        <div
          role='toolbar'
          aria-label='Selected rows'
          className='bg-muted/60 flex flex-wrap items-center gap-2 rounded-md border px-3 py-1.5 text-sm'
        >
          <span className='font-medium'>{picked.length} selected</span>
          <span className='bg-border mx-1 h-4 w-px' aria-hidden='true' />
          <Button
            size='sm'
            variant='ghost'
            disabled={busy || !picked.some((r) => r.queueId)}
            onClick={() => publish(picked.filter((r) => r.queueId))}
          >
            <Icons.send />
            Publish {picked.filter((r) => r.queueId).length || ''}
          </Button>
          <Button
            size='sm'
            variant='ghost'
            className='text-destructive'
            disabled={busy || !picked.some((r) => r.isLive)}
            onClick={() => setConfirm({ kind: 'delete', rows: picked.filter((r) => r.isLive) })}
          >
            <Icons.trash />
            Delete {picked.filter((r) => r.isLive).length || ''}…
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

      {rows.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={Icons.search}
            title='No results'
            description={`No ${noun.many} match ${params.q ? `“${params.q}”` : 'this filter'}${params.q && params.status !== 'all' ? ' with this status' : ''}.`}
            action={
              <Button
                variant='outline'
                onClick={() => {
                  typed.current = '';
                  setText('');
                  void setUrl({ q: null, status: null, page: null });
                }}
              >
                Clear search and filter
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Icons[icon]}
            title={`No ${noun.many} yet`}
            description='What you add here stays a draft until you publish it.'
            action={createAction}
          />
        )
      ) : (
        <div
          className={cn(
            'overflow-hidden rounded-md border transition-opacity',
            loading && 'opacity-60'
          )}
        >
          <Table>
            <TableHeader>
              <TableRow className='hover:bg-transparent'>
                <TableHead className='w-9 pr-0'>
                  <Checkbox
                    checked={allPicked}
                    indeterminate={picked.length > 0 && !allPicked}
                    onCheckedChange={(checked) =>
                      setSelected(checked ? new Set(shownKeys) : new Set())
                    }
                    aria-label='Select all rows on this page'
                  />
                </TableHead>
                <SortHead column='title' sort={params.sort} onSort={toggleSort}>
                  {titleLabel}
                </SortHead>
                {detailLabel ? (
                  <SortHead
                    column='detail'
                    sort={params.sort}
                    onSort={toggleSort}
                    className='hidden md:table-cell'
                  >
                    {detailLabel}
                  </SortHead>
                ) : null}
                <TableHead>Status</TableHead>
                <SortHead
                  column='updated'
                  sort={params.sort}
                  onSort={toggleSort}
                  className='hidden sm:table-cell'
                >
                  Changed
                </SortHead>
                <TableHead className='w-10'>
                  <span className='sr-only'>Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.key}
                  data-state={selected.has(row.key) ? 'selected' : undefined}
                  onClick={(e) => openRow(e, row)}
                  className='group/row h-10 cursor-pointer'
                >
                  <TableCell className='pr-0'>
                    <Checkbox
                      checked={selected.has(row.key)}
                      onCheckedChange={(checked) =>
                        setSelected((current) => {
                          const next = new Set(current);
                          if (checked) next.add(row.key);
                          else next.delete(row.key);
                          return next;
                        })
                      }
                      aria-label={`Select ${row.title}`}
                    />
                  </TableCell>
                  <TableCell className='max-w-0 w-full py-1.5'>
                    <span className='flex min-w-0 items-center gap-2.5'>
                      {showThumbs ? (
                        <span className='bg-muted flex size-7 shrink-0 items-center justify-center overflow-hidden rounded border'>
                          {row.thumb ? (
                            // A media URL of any size, scaled by the browser.
                            // oxlint-disable-next-line nextjs/no-img-element -- see above
                            <img
                              src={row.thumb}
                              alt=''
                              loading='lazy'
                              className='size-full object-contain'
                            />
                          ) : (
                            <Icons.media className='text-muted-foreground size-3.5' />
                          )}
                        </span>
                      ) : null}
                      <Link href={row.url} className='truncate font-medium hover:underline'>
                        {row.title}
                      </Link>
                    </span>
                  </TableCell>
                  {detailLabel ? (
                    <TableCell className='text-muted-foreground hidden max-w-64 truncate font-mono text-xs md:table-cell'>
                      {row.detail}
                    </TableCell>
                  ) : null}
                  <TableCell>
                    <StatusBadge status={row.status} />
                  </TableCell>
                  <TableCell className='text-muted-foreground hidden whitespace-nowrap sm:table-cell'>
                    <Tooltip>
                      <TooltipTrigger render={<span />}>
                        {timeAgo(row.updatedAt, nowDate)}
                      </TooltipTrigger>
                      <TooltipContent>{formatDateTime(row.updatedAt)}</TooltipContent>
                    </Tooltip>
                  </TableCell>
                  <TableCell className='py-1 text-right'>
                    <RowMenu
                      row={row}
                      siteUrl={siteUrl}
                      busy={busy}
                      onPublish={() => publish([row])}
                      onDiscard={() => setConfirm({ kind: 'discard', rows: [row] })}
                      onDelete={() => setConfirm({ kind: 'delete', rows: [row] })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {total > PAGE_SIZES[0] ? (
        <nav
          aria-label='Pagination'
          className='flex flex-wrap items-center justify-between gap-2 text-sm'
        >
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant='ghost' size='sm' />}>
              {params.per} per page
              <Icons.chevronDown />
            </DropdownMenuTrigger>
            <DropdownMenuContent align='start'>
              <DropdownMenuRadioGroup
                value={String(params.per)}
                onValueChange={(value) =>
                  void setUrl({ per: Number(value) === 25 ? null : Number(value), page: null })
                }
              >
                {PAGE_SIZES.map((size) => (
                  <DropdownMenuRadioItem key={size} value={String(size)}>
                    {size} per page
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className='flex items-center gap-2'>
            <span className='text-muted-foreground tabular-nums'>
              Page {Math.min(params.page, pageCount)} of {pageCount}
            </span>
            <Button
              variant='outline'
              size='icon-sm'
              aria-label='Previous page'
              disabled={params.page <= 1}
              onClick={() => void setUrl({ page: params.page - 1 === 1 ? null : params.page - 1 })}
            >
              <Icons.chevronLeft />
            </Button>
            <Button
              variant='outline'
              size='icon-sm'
              aria-label='Next page'
              disabled={params.page >= pageCount}
              onClick={() => void setUrl({ page: params.page + 1 })}
            >
              <Icons.chevronRight />
            </Button>
          </div>
        </nav>
      ) : null}

      <ConfirmDialog
        open={confirm?.kind === 'discard'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title='Discard the draft?'
        confirmLabel='Discard draft'
        danger
        busy={busy}
        onConfirm={() => confirm && discard(confirm.rows)}
      >
        The saved changes are dropped.{' '}
        {confirm?.rows[0]?.isLive
          ? 'The site keeps the published version.'
          : 'It was never published, so it is gone for good.'}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={
          confirm?.rows.length === 1
            ? `Delete ${confirm.rows[0]?.title}?`
            : `Delete ${confirm?.rows.length ?? 0} ${noun.many}?`
        }
        confirmLabel='Delete'
        danger
        busy={busy}
        onConfirm={() => confirm && remove(confirm.rows)}
      >
        {confirm?.rows.length === 1 ? 'It comes' : 'They come'} off the site at once. A copy stays
        in the history, so you can restore {confirm?.rows.length === 1 ? 'it' : 'them'} from
        Changes.
      </ConfirmDialog>
    </div>
  );
}

function SortHead({
  column,
  sort,
  onSort,
  className,
  children
}: {
  column: SortColumn;
  sort: string | null;
  onSort: (column: SortColumn) => void;
  className?: string;
  children: ReactNode;
}) {
  const direction = sort === column ? 'ascending' : sort === `-${column}` ? 'descending' : 'none';
  const Arrow =
    direction === 'ascending' ? Icons.arrowUp : direction === 'descending' ? Icons.arrowDown : null;
  return (
    <TableHead aria-sort={direction} className={className}>
      <button
        type='button'
        onClick={() => onSort(column)}
        className='hover:text-foreground -mx-1 inline-flex items-center gap-1 rounded px-1'
      >
        {children}
        {Arrow ? (
          <Arrow className='size-3.5' />
        ) : (
          <Icons.chevronsUpDown className='size-3.5 opacity-40' />
        )}
      </button>
    </TableHead>
  );
}

function RowMenu({
  row,
  siteUrl,
  busy,
  onPublish,
  onDiscard,
  onDelete
}: {
  row: EntityRow;
  siteUrl: string | null;
  busy: boolean;
  onPublish: () => void;
  onDiscard: () => void;
  onDelete: () => void;
}) {
  const live = row.publicPath && siteUrl ? new URL(row.publicPath, siteUrl).toString() : null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={`Actions for ${row.title}`}
            className='opacity-60 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100'
          />
        }
      >
        <Icons.ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-52'>
        <DropdownMenuItem render={<Link href={row.url} aria-label={`Open ${row.title}`} />}>
          <Icons.edit />
          Open
        </DropdownMenuItem>
        {live ? (
          <DropdownMenuItem
            render={<a href={live} target='_blank' rel='noreferrer' aria-label='View on site' />}
          >
            <Icons.externalLink />
            View on site
          </DropdownMenuItem>
        ) : null}
        {row.queueId ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={busy} onClick={onPublish}>
              <Icons.send />
              Publish now
            </DropdownMenuItem>
            <DropdownMenuItem disabled={busy} onClick={onDiscard}>
              <Icons.discard />
              Discard draft…
            </DropdownMenuItem>
          </>
        ) : null}
        {row.isLive ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant='destructive' disabled={busy} onClick={onDelete}>
              <Icons.trash />
              Delete…
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
