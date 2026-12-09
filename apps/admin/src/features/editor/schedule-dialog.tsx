'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDateTime } from '@/lib/format';
import {
  localInput,
  localInputFor,
  scheduleProblem,
  timeZoneName,
  toInstant
} from './schedule-time';

/**
 * Picks when to publish, in the browser's time zone, and hands back an absolute instant. Used by
 * the editors (which save first) and by the publishing queue.
 */
export function ScheduleDialog({
  open,
  onOpenChange,
  onSchedule,
  current,
  name
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** An absolute instant (ISO). */
  onSchedule: (at: string) => void;
  /** When it is scheduled now, to start from and to say so. */
  current?: string | null;
  /** What is being scheduled, for the title ("Footer"). */
  name?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-sm'>
        {/* Mounted per opening, so the time starts fresh each time. */}
        {open ? (
          <SchedulePicker
            current={current ?? null}
            name={name}
            onSchedule={(at) => {
              onOpenChange(false);
              onSchedule(at);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SchedulePicker({
  current,
  name,
  onSchedule
}: {
  current: string | null;
  name?: string;
  onSchedule: (at: string) => void;
}) {
  const id = useId();
  const [when, setWhen] = useState(() =>
    current ? localInputFor(current) : localInput(60 * 60 * 1000)
  );
  const [touched, setTouched] = useState(false);
  const problem = scheduleProblem(when);
  const zone = timeZoneName();

  return (
    <form
      className='grid gap-4'
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        const at = toInstant(when);
        if (!problem && at) onSchedule(at);
      }}
    >
      <DialogHeader>
        <DialogTitle>{current ? 'Reschedule' : 'Schedule publishing'}</DialogTitle>
        <DialogDescription>
          {current
            ? `${name ?? 'This'} is set to publish ${formatDateTime(current)}. Pick a new time.`
            : `${name ? `The changes to ${name} are` : 'Your changes are'} saved now and go live at the time you pick.`}
        </DialogDescription>
      </DialogHeader>
      <div className='grid gap-2'>
        <Label htmlFor={id}>Publish on</Label>
        <Input
          id={id}
          type='datetime-local'
          value={when}
          min={localInput(60_000)}
          aria-invalid={touched && problem ? true : undefined}
          aria-describedby={`${id}-hint`}
          onChange={(e) => setWhen(e.target.value)}
        />
        <p id={`${id}-hint`} className='text-muted-foreground text-xs'>
          {touched && problem ? (
            <span className='text-destructive'>{problem}</span>
          ) : (
            <>Your time zone{zone ? `: ${zone}` : ''}.</>
          )}
        </p>
      </div>
      <DialogFooter>
        <DialogClose render={<Button type='button' variant='outline' />}>Cancel</DialogClose>
        <Button type='submit'>{current ? 'Reschedule' : 'Schedule'}</Button>
      </DialogFooter>
    </form>
  );
}
