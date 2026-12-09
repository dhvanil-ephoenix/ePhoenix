'use client';

import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { getMediaItem, listMedia, type MediaItem } from '../actions';
import type { MediaKind } from '../schema';
import { MediaThumb, mediaType } from './media-thumb';
import { MediaUploadDialog } from './media-upload-dialog';
import { Icons } from '@/components/icons';
import { cn } from '@/lib/utils';

/** Picks one image, or one video for a video field, from the media library (stores its id). */
export function MediaPickerField({
  label,
  description,
  required,
  accept = 'image',
  value,
  onChange
}: {
  label: string;
  description?: string;
  required?: boolean;
  /** What the field takes: images (the default) or videos. */
  accept?: MediaKind;
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const [loaded, setLoaded] = useState<MediaItem | null>(null);
  const [open, setOpen] = useState(false);
  const labelId = useId();
  // Only show what matches the current value (derived, not synced).
  const selected = value && loaded?.id === value ? loaded : null;

  useEffect(() => {
    if (!value || loaded?.id === value) return;
    let cancelled = false;
    void getMediaItem(value).then((res) => {
      if (!cancelled) setLoaded(res.ok ? res.data : null);
    });
    return () => {
      cancelled = true;
    };
  }, [value, loaded?.id]);

  return (
    <Field>
      <FieldLabel id={labelId}>
        {label}
        {required && ' *'}
      </FieldLabel>
      <div className='flex flex-wrap items-stretch gap-3' aria-labelledby={labelId}>
        <button
          type='button'
          onClick={() => setOpen(true)}
          aria-label={value ? `Change ${label.toLowerCase()}` : undefined}
          className={cn(
            'bg-muted/40 hover:border-primary/60 focus-visible:ring-ring/50 relative flex h-28 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg border transition focus-visible:ring-[3px] focus-visible:outline-none',
            !value && 'border-dashed'
          )}
        >
          {selected ? (
            <MediaThumb item={selected} className='size-full object-contain' />
          ) : value ? (
            <span className='text-muted-foreground text-xs'>Loading…</span>
          ) : (
            <span className='text-muted-foreground grid justify-items-center gap-1 text-xs'>
              <Icons.elementImage className='size-6' aria-hidden='true' />
              Choose {accept}
            </span>
          )}
        </button>
        {value ? (
          <div className='grid min-w-0 content-center gap-2'>
            <div className='grid min-w-0 gap-0.5'>
              <p className='truncate text-sm'>{selected?.alt || 'No alt text'}</p>
              {selected ? (
                <p className='text-muted-foreground text-xs'>
                  {selected.width} × {selected.height} · {mediaType(selected.mime).toUpperCase()}
                </p>
              ) : null}
            </div>
            <div className='flex gap-2'>
              <Button type='button' variant='outline' size='sm' onClick={() => setOpen(true)}>
                Change
              </Button>
              <Button type='button' variant='ghost' size='sm' onClick={() => onChange(null)}>
                Remove
              </Button>
            </div>
          </div>
        ) : null}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className='sm:max-w-3xl'>
            <DialogHeader>
              <DialogTitle>Choose {label.toLowerCase()}</DialogTitle>
              <DialogDescription>
                Pick {accept === 'video' ? 'a video' : 'an image'} from the library or upload a new
                one.
              </DialogDescription>
            </DialogHeader>
            {open && (
              <MediaBrowser
                accept={accept}
                onPick={(item) => {
                  setLoaded(item);
                  onChange(item.id);
                  setOpen(false);
                }}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  );
}

/** Paged, searchable grid of the library (search runs in SQL on alt text). */
function MediaBrowser({
  accept,
  onPick
}: {
  accept: MediaKind;
  onPick: (item: MediaItem) => void;
}) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Search and "Load more" fetch one page from SQL; nothing polls.
  useEffect(() => {
    let cancelled = false;
    void listMedia({ page, q, kind: accept }).then((res) => {
      if (cancelled) return;
      if (!res.ok) return setError(res.error);
      setError(null);
      setTotal(res.data.total);
      setItems((prev) => (page === 1 ? res.data.items : [...prev, ...res.data.items]));
    });
    return () => {
      cancelled = true;
    };
  }, [page, q, accept]);

  const refreshFirstPage = async () => {
    const res = await listMedia({ page: 1, q, kind: accept });
    if (!res.ok) return setError(res.error);
    setPage(1);
    setTotal(res.data.total);
    setItems(res.data.items);
  };

  return (
    <div className='grid gap-4'>
      <div className='flex flex-wrap gap-2'>
        <Input
          type='search'
          aria-label='Search by alt text'
          placeholder='Search by alt text'
          className='max-w-xs'
          value={q}
          onChange={(e) => {
            setPage(1);
            setQ(e.target.value);
          }}
        />
        <MediaUploadDialog
          triggerLabel='Upload new'
          accept={accept}
          onUploaded={() => void refreshFirstPage()}
        />
      </div>
      {error && (
        <p role='alert' className='text-destructive text-sm'>
          {error}
        </p>
      )}
      {items.length === 0 && !error ? (
        <p className='text-muted-foreground text-sm'>No {accept}s yet.</p>
      ) : (
        <ul className='grid max-h-[50vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-4'>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type='button'
                onClick={() => onPick(item)}
                className='hover:ring-primary focus-visible:ring-primary w-full overflow-hidden rounded-md border text-left focus-visible:ring-2 hover:ring-2'
              >
                <MediaThumb item={item} className='bg-muted aspect-square w-full object-contain' />
                <span className='block truncate px-2 py-1 text-xs'>{item.alt}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length < total && (
        <Button
          type='button'
          variant='outline'
          className='w-fit'
          onClick={() => setPage((p) => p + 1)}
        >
          Load more
        </Button>
      )}
    </div>
  );
}
