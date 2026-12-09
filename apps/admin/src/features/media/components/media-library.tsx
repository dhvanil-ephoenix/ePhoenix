'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { VersionHistory } from '@/features/history/components/history-panel';
import { formatBytes, formatDateTime } from '@/lib/format';
import { deleteMedia, getMediaUsage, updateMediaAlt, type MediaItem } from '../actions';
import { MediaThumb, mediaType } from './media-thumb';

/**
 * The library, as a grid of previews or a compact list. A file opens in a side sheet: its alt text
 * (and versions), size, where it is used, its URL, and delete.
 */
export function MediaLibrary({ items, view }: { items: MediaItem[]; view: 'grid' | 'list' }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items.find((item) => item.id === openId) ?? null;

  return (
    <>
      {view === 'list' ? (
        <div className='overflow-hidden rounded-md border'>
          <Table>
            <TableHeader>
              <TableRow className='hover:bg-transparent'>
                <TableHead className='w-14'>
                  <span className='sr-only'>Preview</span>
                </TableHead>
                <TableHead>Alt text</TableHead>
                <TableHead className='hidden md:table-cell'>Type</TableHead>
                <TableHead className='hidden sm:table-cell'>Size</TableHead>
                <TableHead className='hidden lg:table-cell'>Uploaded</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow
                  key={item.id}
                  className='cursor-pointer'
                  onClick={() => setOpenId(item.id)}
                >
                  <TableCell className='py-1.5'>
                    <MediaThumb
                      item={item}
                      className='bg-muted size-10 rounded border object-contain'
                    />
                  </TableCell>
                  <TableCell className='max-w-0 w-full'>
                    <button
                      type='button'
                      onClick={() => setOpenId(item.id)}
                      className='block max-w-full truncate text-left font-medium hover:underline'
                    >
                      {item.alt}
                    </button>
                  </TableCell>
                  <TableCell className='text-muted-foreground hidden md:table-cell'>
                    {mediaType(item.mime)}
                  </TableCell>
                  <TableCell className='text-muted-foreground hidden whitespace-nowrap sm:table-cell'>
                    {item.width} × {item.height} · {formatBytes(item.bytes)}
                  </TableCell>
                  <TableCell className='text-muted-foreground hidden whitespace-nowrap lg:table-cell'>
                    {formatDateTime(item.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <ul className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type='button'
                onClick={() => setOpenId(item.id)}
                aria-label={`Details of ${item.alt}`}
                className='group hover:border-foreground/20 focus-visible:ring-ring/50 block w-full overflow-hidden rounded-lg border text-left transition-colors focus-visible:ring-[3px] focus-visible:outline-none'
              >
                <MediaThumb item={item} className='bg-muted aspect-video w-full object-contain' />
                <span className='grid gap-0.5 p-2.5 text-sm'>
                  <span className='line-clamp-1' title={item.alt}>
                    {item.alt}
                  </span>
                  <span className='text-muted-foreground text-xs'>
                    {item.width} × {item.height} · {formatBytes(item.bytes)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <MediaSheet item={open} onClose={() => setOpenId(null)} />
    </>
  );
}

function MediaSheet({ item, onClose }: { item: MediaItem | null; onClose: () => void }) {
  return (
    <Sheet open={item !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent className='w-full gap-0 overflow-y-auto sm:max-w-md'>
        {item ? <MediaDetails key={item.id} item={item} onDeleted={onClose} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function MediaDetails({ item, onDeleted }: { item: MediaItem; onDeleted: () => void }) {
  const router = useRouter();
  const [alt, setAlt] = useState(item.alt);
  const [usage, setUsage] = useState<string[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, start] = useTransition();

  const saveAlt = () =>
    start(async () => {
      const res = await updateMediaAlt(item.id, alt);
      if (!res.ok) return void toast.error(res.error);
      toast.success('Alt text saved.');
      router.refresh();
    });

  const loadUsage = () =>
    start(async () => {
      const res = await getMediaUsage(item.id);
      if (!res.ok) return void toast.error(res.error);
      setUsage(res.data);
    });

  const remove = () =>
    start(async () => {
      const res = await deleteMedia(item.id);
      if (!res.ok) return void toast.error(res.error);
      toast.success('Deleted. Restore it from Changes if you need it again.');
      onDeleted();
      router.refresh();
    });

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(item.url);
      toast.success('URL copied.');
    } catch {
      toast.error('Could not copy. Select the URL and copy it instead.');
    }
  };

  return (
    <>
      <SheetHeader className='border-b'>
        <SheetTitle className='line-clamp-2 pr-6'>{item.alt}</SheetTitle>
        <SheetDescription>
          {mediaType(item.mime)} · {item.width} × {item.height} · {formatBytes(item.bytes)} ·
          uploaded {formatDateTime(item.created_at)}
        </SheetDescription>
      </SheetHeader>
      <div className='grid gap-6 p-4'>
        <MediaThumb
          item={item}
          className='bg-muted max-h-64 w-full rounded-md border object-contain'
        />

        <div className='grid gap-2'>
          <Label htmlFor='media-alt'>Alt text *</Label>
          <Textarea
            id='media-alt'
            value={alt}
            maxLength={300}
            onChange={(e) => setAlt(e.target.value)}
          />
          <p className='text-muted-foreground text-xs'>
            What it shows, for people who can&apos;t see it and for search engines.
          </p>
          <Button
            variant='outline'
            className='justify-self-start'
            disabled={busy || !alt.trim() || alt.trim() === item.alt}
            onClick={saveAlt}
          >
            Save alt text
          </Button>
        </div>

        <section aria-label='Usage' className='grid gap-2'>
          <div className='flex items-center justify-between gap-2'>
            <h3 className='text-sm font-medium'>Where it is used</h3>
            <Button size='sm' variant='ghost' disabled={busy} onClick={loadUsage}>
              {usage === null ? 'Usage' : 'Check again'}
            </Button>
          </div>
          {usage === null ? (
            <p className='text-muted-foreground text-sm'>Check before deleting or replacing it.</p>
          ) : usage.length ? (
            <ul className='list-disc pl-5 text-sm'>
              {usage.map((place) => (
                <li key={place}>{place}</li>
              ))}
            </ul>
          ) : (
            <p className='text-muted-foreground text-sm'>Not used anywhere. It can be deleted.</p>
          )}
        </section>

        <div className='grid gap-2'>
          <Label htmlFor='media-url'>URL</Label>
          <div className='flex gap-2'>
            <input
              id='media-url'
              readOnly
              value={item.url}
              onFocus={(e) => e.currentTarget.select()}
              className='bg-muted/50 text-muted-foreground min-w-0 flex-1 truncate rounded-md border px-2.5 font-mono text-xs'
            />
            <Button variant='outline' onClick={() => void copyUrl()}>
              <Icons.copy />
              Copy URL
            </Button>
          </div>
        </div>

        <VersionHistory
          entityType='media'
          entityKey={item.id}
          kind={null}
          title='Versions of this file'
        />
      </div>
      <SheetFooter className='border-t'>
        <Button
          variant='destructive'
          className='justify-self-start'
          disabled={busy}
          onClick={() => setDeleting(true)}
        >
          <Icons.trash />
          Delete
        </Button>
      </SheetFooter>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title='Delete this file?'
        confirmLabel='Delete'
        danger
        busy={busy}
        onConfirm={remove}
      >
        It leaves the library and the site. You can restore it later from Changes, under Recently
        deleted. Images that are still used somewhere can&apos;t be deleted.
      </ConfirmDialog>
    </>
  );
}
