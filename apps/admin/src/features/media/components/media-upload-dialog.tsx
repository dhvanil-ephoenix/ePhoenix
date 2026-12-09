'use client';

import { useId, useState } from 'react';
import { toast } from 'sonner';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { IMAGE_MIME, VIDEO_MIME, type MediaKind } from '../schema';
import { checkFile, uploadMedia } from '../upload';

const COPY: Record<MediaKind | 'any', { noun: string; title: string; types: string }> = {
  image: {
    noun: 'image',
    title: 'Upload an image',
    types: 'JPEG, PNG, WebP, AVIF or GIF, up to 10 MB.'
  },
  video: {
    noun: 'video',
    title: 'Upload a video',
    types: 'A short MP4 or WebM clip, up to 25 MB. It plays muted, so leave out sound.'
  },
  any: {
    noun: 'file',
    title: 'Upload an image or video',
    types: 'Images: JPEG, PNG, WebP, AVIF or GIF, up to 10 MB. Videos: MP4 or WebM, up to 25 MB.'
  }
};

/**
 * Upload one image or video with its (required) alt text; `accept` narrows it to one kind when a
 * field takes only images or only videos.
 */
export function MediaUploadDialog({
  onUploaded,
  triggerLabel = 'Upload',
  accept
}: {
  onUploaded?: (id: string) => void;
  triggerLabel?: string;
  accept?: MediaKind;
}) {
  const copy = COPY[accept ?? 'any'];
  const types = Object.keys(
    accept === 'image'
      ? IMAGE_MIME
      : accept === 'video'
        ? VIDEO_MIME
        : { ...IMAGE_MIME, ...VIDEO_MIME }
  ).join(',');
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileId = useId();
  const altId = useId();

  const reset = () => {
    setFile(null);
    setAlt('');
    setError(null);
  };

  const submit = async () => {
    if (!file) return setError(`Choose ${copy.noun === 'image' ? 'an' : 'a'} ${copy.noun} first.`);
    if (!alt.trim()) return setError(`Alt text is required: describe what the ${copy.noun} shows.`);
    setBusy(true);
    setError(null);
    try {
      const id = await uploadMedia(file, alt, accept);
      toast.success('Added to the library.');
      onUploaded?.(id);
      reset();
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next: boolean) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button type='button' />}>{triggerLabel}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.types} Alt text is required.</DialogDescription>
        </DialogHeader>
        <div className='grid gap-4'>
          <div className='grid gap-2'>
            <Label htmlFor={fileId}>File</Label>
            <Input
              id={fileId}
              type='file'
              accept={types}
              onChange={(e) => {
                const next = e.target.files?.[0] ?? null;
                setError(next ? checkFile(next, accept) : null);
                setFile(next);
              }}
            />
          </div>
          <div className='grid gap-2'>
            <Label htmlFor={altId}>Alt text *</Label>
            <Textarea
              id={altId}
              value={alt}
              maxLength={300}
              placeholder='What it shows, e.g. "Engineers reviewing a dashboard"'
              onChange={(e) => setAlt(e.target.value)}
            />
          </div>
          {error && (
            <p role='alert' className='text-destructive text-sm'>
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type='button' disabled={busy || !file} onClick={() => void submit()}>
            {busy ? 'Uploading…' : 'Upload'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
