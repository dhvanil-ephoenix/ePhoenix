'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatBytes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { MEDIA_MIME } from '../schema';
import { checkFile, uploadMedia } from '../upload';

interface Pending {
  key: string;
  file: File;
  preview: string;
  alt: string;
  /** Why it can't go (wrong type, too big, the upload failed), or null. */
  error: string | null;
}

const TYPES = Object.keys(MEDIA_MIME).join(',');
let counter = 0;

function toPending(files: Iterable<File>): Pending[] {
  return [...files].map((file) => ({
    key: `${Date.now()}-${counter++}`,
    file,
    preview: URL.createObjectURL(file),
    alt: '',
    error: checkFile(file)
  }));
}

/**
 * Upload several images or videos at once, each with its own alt text. Files can be chosen,
 * or dropped on the dialog or anywhere on the library page.
 */
export function MediaBulkUpload() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  // The list as last rendered, for clean-up and for the end of an upload run.
  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
  }, [items]);

  const clear = () => {
    for (const item of latest.current) URL.revokeObjectURL(item.preview);
    setItems([]);
  };
  const add = (files: Iterable<File>) => {
    const next = toPending(files);
    if (next.length === 0) return;
    setItems((current) => [...current, ...next]);
    setOpen(true);
  };
  const update = (key: string, change: Partial<Pending>) =>
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...change } : item))
    );
  const drop = (key: string) =>
    setItems((current) => {
      const gone = current.find((item) => item.key === key);
      if (gone) URL.revokeObjectURL(gone.preview);
      return current.filter((item) => item.key !== key);
    });

  // Files dropped anywhere on the page open the dialog with them (through a ref, so the listeners
  // are added once).
  const addFiles = useRef(add);
  useEffect(() => {
    addFiles.current = add;
  });
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      if (e.dataTransfer?.files.length) addFiles.current(e.dataTransfer.files);
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  // Object URLs are released when the screen goes.
  useEffect(
    () => () => {
      for (const item of latest.current) URL.revokeObjectURL(item.preview);
    },
    [latest]
  );

  const ready = items.filter((item) => !item.error);
  const missingAlt = ready.some((item) => !item.alt.trim());

  const uploadAll = async () => {
    if (missingAlt) {
      for (const item of ready)
        if (!item.alt.trim())
          update(item.key, { error: 'Alt text is required: describe what it shows.' });
      return;
    }
    setBusy(true);
    let done = 0;
    for (const item of ready) {
      try {
        await uploadMedia(item.file, item.alt.trim());
        done++;
        drop(item.key);
      } catch (e) {
        update(item.key, { error: e instanceof Error ? e.message : 'Upload failed.' });
      }
    }
    setBusy(false);
    if (done > 0) {
      toast.success(done === 1 ? 'Added to the library.' : `${done} files added to the library.`);
      router.refresh();
    }
    // Everything chosen went up: close. Anything refused stays, with its reason.
    if (done === items.length) setOpen(false);
  };

  return (
    <>
      {dragging && !open ? (
        <div
          aria-hidden='true'
          className='bg-primary/5 border-primary pointer-events-none fixed inset-2 z-50 flex items-center justify-center rounded-xl border-2 border-dashed backdrop-blur-[1px]'
        >
          <p className='bg-background rounded-md px-4 py-2 text-sm font-medium shadow'>
            Drop to upload
          </p>
        </div>
      ) : null}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return;
          setOpen(next);
          if (!next) clear();
        }}
      >
        <DialogTrigger render={<Button />}>
          <Icons.upload />
          Upload
        </DialogTrigger>
        <DialogContent className='sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle>Upload images or videos</DialogTitle>
            <DialogDescription>
              Images: JPEG, PNG, WebP, AVIF or GIF, up to 10 MB. Videos: MP4 or WebM, up to 25 MB.
              Each needs alt text.
            </DialogDescription>
          </DialogHeader>

          <label
            htmlFor={inputId}
            className={cn(
              'hover:bg-muted/50 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center text-sm transition-colors',
              items.length > 0 && 'py-3'
            )}
          >
            <Icons.upload className='text-muted-foreground size-5' />
            <span className='font-medium'>Choose files or drop them here</span>
            <input
              id={inputId}
              type='file'
              multiple
              accept={TYPES}
              className='sr-only'
              onChange={(e) => {
                if (e.target.files) add(e.target.files);
                e.target.value = '';
              }}
            />
          </label>

          {items.length > 0 ? (
            <ul className='-mx-1 grid max-h-[50vh] gap-3 overflow-y-auto px-1'>
              {items.map((item) => (
                <li key={item.key} className='grid grid-cols-[4.5rem_1fr_auto] gap-3'>
                  <span className='bg-muted flex aspect-square items-center justify-center overflow-hidden rounded-md border'>
                    {item.file.type.startsWith('video/') ? (
                      <video src={item.preview} muted className='size-full object-cover' />
                    ) : (
                      // oxlint-disable-next-line nextjs/no-img-element -- a local preview
                      <img src={item.preview} alt='' className='size-full object-cover' />
                    )}
                  </span>
                  <div className='grid min-w-0 gap-1.5'>
                    <p className='truncate text-xs'>
                      <span className='font-medium'>{item.file.name}</span>
                      <span className='text-muted-foreground'>
                        {' '}
                        · {formatBytes(item.file.size)}
                      </span>
                    </p>
                    <Label htmlFor={`${item.key}-alt`} className='sr-only'>
                      Alt text *
                    </Label>
                    <Textarea
                      id={`${item.key}-alt`}
                      value={item.alt}
                      maxLength={300}
                      rows={2}
                      disabled={busy}
                      aria-invalid={item.error ? true : undefined}
                      placeholder='Alt text: what it shows, e.g. "Engineers reviewing a dashboard"'
                      onChange={(e) =>
                        update(item.key, { alt: e.target.value, error: checkFile(item.file) })
                      }
                      className='min-h-0 text-sm'
                    />
                    {item.error ? (
                      <p role='alert' className='text-destructive text-xs'>
                        {item.error}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    variant='ghost'
                    size='icon-sm'
                    disabled={busy}
                    aria-label={`Remove ${item.file.name}`}
                    onClick={() => drop(item.key)}
                  >
                    <Icons.close />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}

          <DialogFooter>
            <Button disabled={busy || ready.length === 0} onClick={() => void uploadAll()}>
              {busy ? 'Uploading…' : ready.length > 1 ? `Upload ${ready.length} files` : 'Upload'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
