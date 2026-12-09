'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { ScheduleDialog } from '@/features/editor/schedule-dialog';
import type { ActionResult } from '@/lib/action-result';
import { discardDraft, previewDraft, publishNow, scheduleDraft, unscheduleDraft } from '../actions';

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<ActionResult<unknown>>, success: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else toast.success(success);
      router.refresh();
    });
  return { act, pending };
}

/** Row actions for an open draft or a scheduled item. Publishing and discarding ask first. */
export function QueueRowActions({
  id,
  status,
  name,
  publishAt = null
}: {
  id: string;
  status: 'draft' | 'scheduled';
  /** When a scheduled item goes live. */
  publishAt?: string | null;
  /** What the change is to ("Footer", "FAQ: Do you sign NDAs?"), for the questions. */
  name: string;
}) {
  const { act, pending } = useAct();
  const [scheduling, setScheduling] = useState(false);
  const [asking, setAsking] = useState<'publish' | 'discard' | null>(null);

  const preview = async () => {
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    const res = await previewDraft(id);
    if (!res.ok) {
      tab?.close();
      return void toast.error(res.error);
    }
    if (tab) tab.location.href = res.data;
  };

  return (
    <div className='flex items-center justify-end gap-1'>
      <Button size='sm' disabled={pending} onClick={() => setAsking('publish')}>
        Publish now
      </Button>
      <Button size='sm' variant='outline' disabled={pending} onClick={() => void preview()}>
        Preview
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant='ghost'
              size='icon-sm'
              aria-label={`More actions for ${name}`}
              disabled={pending}
            />
          }
        >
          <Icons.ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-48'>
          <DropdownMenuItem onClick={() => setScheduling(true)}>
            <Icons.calendar />
            {status === 'scheduled' ? 'Reschedule…' : 'Schedule…'}
          </DropdownMenuItem>
          {status === 'scheduled' ? (
            <DropdownMenuItem
              onClick={() => act(() => unscheduleDraft(id), 'Moved back to drafts')}
            >
              <Icons.unschedule />
              Unschedule
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant='destructive' onClick={() => setAsking('discard')}>
            <Icons.discard />
            Discard draft…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ScheduleDialog
        open={scheduling}
        onOpenChange={setScheduling}
        current={status === 'scheduled' ? publishAt : null}
        name={name}
        onSchedule={(at) => act(() => scheduleDraft(id, at), 'Scheduled')}
      />
      <ConfirmDialog
        open={asking === 'publish'}
        onOpenChange={(next) => !next && setAsking(null)}
        title={`Publish ${name} now?`}
        confirmLabel='Publish'
        busy={pending}
        onConfirm={() => act(() => publishNow(id), 'Published')}
      >
        The site shows this change within a moment.
        {status === 'scheduled' ? ' Its schedule is dropped.' : ''}
      </ConfirmDialog>
      <ConfirmDialog
        open={asking === 'discard'}
        onOpenChange={(next) => !next && setAsking(null)}
        title={`Discard the draft of ${name}?`}
        confirmLabel='Discard'
        danger
        busy={pending}
        onConfirm={() => act(() => discardDraft(id), 'Discarded')}
      >
        The saved changes are dropped. The site keeps what is published now.
      </ConfirmDialog>
    </div>
  );
}
