'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ButtonGroup, ButtonGroupSeparator } from '@/components/ui/button-group';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import type { DraftInfo } from '@/lib/publishing';
import { BreadcrumbTitle } from '@/components/app/breadcrumb-title';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { EntryStatus } from './entry-status';
import { ScheduleDialog } from './schedule-dialog';
import { useUnsavedGuard } from './unsaved-guard';

/** What a save is for: a draft, a preview of it, scheduling or publishing. */
export type Intent = 'draft' | 'preview' | 'schedule' | 'publish';

export interface EditorActions {
  busy: boolean;
  /** Save the form as a draft. */
  onSave: () => void;
  onPublish: () => void;
  onSchedule: (at: string) => void;
  /** Save, then open the saved draft on the site in a new tab. */
  onPreviewDraft?: () => void;
  /** Only for a scheduled entry. */
  onUnschedule?: () => void;
  /** Only when there is a draft. */
  onDiscard?: () => void;
  /** Only for rows that can be deleted. */
  onDelete?: () => void;
}

const noSubscribe = () => () => {};
const isClient = () => true;
const isServer = () => false;

/**
 * The edit screen's header: back to the list, the entry's title and status, and
 * the actions (Save, and Publish with its menu: preview, schedule, discard, delete). Discard and
 * Delete ask first. Ctrl/⌘+S saves.
 */
export function EditorHeader({
  back,
  title,
  description,
  isLive,
  draft,
  dirty,
  actions,
  tools,
  compact = false,
  lead
}: {
  back?: { href: string; label: string };
  title: string;
  /** One line under the title (what this screen edits). */
  description?: string;
  isLive: boolean;
  draft: DraftInfo | null;
  /** The form differs from what was loaded. */
  dirty: boolean;
  actions: EditorActions;
  /** Extra controls before Save (the preview toggle). */
  tools?: ReactNode;
  /**
   * The visual editor's top bar: one row across the screen, not stuck under the dashboard's
   * header, with `lead` (its Exit) where the back link would be.
   */
  compact?: boolean;
  lead?: ReactNode;
}) {
  const [confirm, setConfirm] = useState<'discard' | 'delete' | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const { busy } = actions;

  // Ctrl/⌘+S saves a draft, wherever the focus is.
  const save = useRef(actions.onSave);
  const guard = useUnsavedGuard(dirty);
  useEffect(() => {
    save.current = actions.onSave;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        save.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const scheduled = draft?.status === 'scheduled';
  // False on the server and while hydrating, true once the editor is interactive: end-to-end tests
  // wait for it, since text typed before hydration is reset to the server value.
  const hydrated = useSyncExternalStore(noSubscribe, isClient, isServer);

  return (
    <div
      data-editor-ready={hydrated || undefined}
      className={
        compact
          ? 'bg-background shrink-0 border-b px-3 py-2'
          : 'bg-background/95 sticky top-(--app-header) z-20 -mx-4 -mt-4 border-b px-4 pt-3 pb-3 backdrop-blur md:-mx-6 md:-mt-6 md:px-6'
      }
    >
      {compact ? null : <BreadcrumbTitle title={title} />}
      {back && !compact ? (
        <Link
          href={back.href}
          className='text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs font-medium'
        >
          <Icons.chevronLeft className='size-3.5' aria-hidden='true' />
          {back.label}
        </Link>
      ) : null}
      <div
        className={
          compact ? 'flex items-center gap-x-3' : 'mt-1 flex flex-wrap items-center gap-x-3 gap-y-2'
        }
      >
        {compact ? lead : null}
        <h1
          className={
            compact
              ? 'min-w-0 truncate text-base font-semibold'
              : 'min-w-0 truncate text-xl font-semibold tracking-tight'
          }
        >
          {title.trim() || 'Untitled'}
        </h1>
        <EntryStatus isLive={isLive} draft={draft} />
        {dirty ? (
          <span className='text-muted-foreground flex items-center gap-1.5 text-xs'>
            <span aria-hidden='true' className='bg-status-changed size-1.5 rounded-full' />
            Unsaved changes
          </span>
        ) : null}
        <div
          className={
            compact
              ? 'ml-auto flex items-center gap-2'
              : 'ml-auto flex flex-wrap items-center gap-2'
          }
        >
          {tools}
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={busy}
            onClick={actions.onSave}
            title='Save as a draft (⌘S)'
          >
            Save
          </Button>
          <ButtonGroup>
            <Button type='button' size='sm' disabled={busy} onClick={actions.onPublish}>
              {busy ? <Spinner className='size-3.5' /> : null}
              Publish
            </Button>
            <ButtonGroupSeparator className='bg-primary-foreground/30' />
            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={busy}
                render={
                  <Button type='button' size='icon-sm' aria-label='More publishing actions' />
                }
              >
                <Icons.chevronDown aria-hidden='true' />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-60'>
                {actions.onPreviewDraft ? (
                  <DropdownMenuItem onClick={actions.onPreviewDraft}>
                    <Icons.openExternal />
                    Preview draft in a new tab
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onClick={() => setScheduling(true)}>
                  <Icons.calendar />
                  {scheduled ? 'Reschedule…' : 'Schedule…'}
                </DropdownMenuItem>
                {scheduled && actions.onUnschedule ? (
                  <DropdownMenuItem onClick={actions.onUnschedule}>
                    <Icons.unschedule />
                    Unschedule
                  </DropdownMenuItem>
                ) : null}
                {actions.onDiscard || actions.onDelete ? <DropdownMenuSeparator /> : null}
                {actions.onDiscard ? (
                  <DropdownMenuItem onClick={() => setConfirm('discard')}>
                    <Icons.discard />
                    Discard draft…
                  </DropdownMenuItem>
                ) : null}
                {actions.onDelete ? (
                  <DropdownMenuItem variant='destructive' onClick={() => setConfirm('delete')}>
                    <Icons.trash />
                    Delete…
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </ButtonGroup>
        </div>
      </div>
      {description ? <p className='text-muted-foreground mt-1 text-sm'>{description}</p> : null}
      {draft?.error ? (
        <p role='alert' className='text-destructive mt-2 text-xs'>
          The last scheduled publish failed: {draft.error}
        </p>
      ) : null}

      <ScheduleDialog
        open={scheduling}
        onOpenChange={setScheduling}
        current={scheduled ? draft?.publishAt : null}
        name={title.trim() || undefined}
        onSchedule={actions.onSchedule}
      />
      <ConfirmDialog
        open={confirm === 'discard'}
        onOpenChange={(open) => setConfirm(open ? 'discard' : null)}
        title='Discard the draft?'
        confirmLabel='Discard draft'
        danger
        busy={busy}
        onConfirm={() => actions.onDiscard?.()}
      >
        Your saved changes are dropped and the editor goes back to the published version. The site
        is not affected.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(open) => setConfirm(open ? 'delete' : null)}
        title='Delete this entry?'
        confirmLabel='Delete'
        danger
        busy={busy}
        onConfirm={() => actions.onDelete?.()}
      >
        It comes off the site at once. A copy stays in its history, so it can be restored later.
      </ConfirmDialog>
      <ConfirmDialog
        open={guard.pending !== null}
        onOpenChange={(open) => {
          if (!open) guard.stay();
        }}
        title='Leave without saving?'
        confirmLabel='Leave'
        danger
        onConfirm={guard.leave}
      >
        Your changes since the last save will be lost. Choose Cancel and then Save to keep them.
      </ConfirmDialog>
    </div>
  );
}
