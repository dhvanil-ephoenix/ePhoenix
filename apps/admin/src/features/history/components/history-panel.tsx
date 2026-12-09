'use client';

import { diffPayload } from '@ephoenix/content';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import {
  getVersionPair,
  listVersions,
  lookupNames,
  restoreVersion,
  revertChangeset
} from '@/features/history/actions';
import { CompareView } from '@/features/history/components/compare-view';
import {
  canRestore,
  defaultPair,
  eventLabel,
  namesWanted,
  orderPair,
  versionLine,
  type Names,
  type VersionLike
} from '@/features/history/labels';
import { EDITABLE, type EditableKind } from '@/features/publishing/entities';
import type { ActionResult } from '@/lib/action-result';

interface VersionItem extends VersionLike {
  id: string;
  restored_from: string | null;
}

interface Comparison {
  before: VersionItem;
  after: VersionItem;
  /** The version the restore buttons bring back (null when restoring makes no sense). */
  target: VersionItem | null;
}

/**
 * An item's history under its editor, collapsed until opened: every saved version, newest first,
 * with a compare dialog (any two versions) and restore as a draft or live. After a restore the
 * page reloads, so the editor shows what was restored.
 */
export function HistoryPanel({ kind, entityKey }: { kind: EditableKind; entityKey: string }) {
  return (
    <VersionHistory
      entityType={EDITABLE[kind].entityType}
      entityKey={entityKey}
      kind={kind}
      title='History'
    />
  );
}

/** The version list for any entity; `kind` null (media) compares with generic labels. */
export function VersionHistory({
  entityType,
  entityKey,
  kind,
  title
}: {
  entityType: string;
  entityKey: string;
  kind: EditableKind | null;
  title: string;
}) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<VersionItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState<Comparison | null>(null);
  const [loading, startLoading] = useTransition();

  const load = (beforeSeq: number | null) =>
    startLoading(async () => {
      let res: Awaited<ReturnType<typeof listVersions>>;
      try {
        res = await listVersions(entityType, entityKey, beforeSeq);
      } catch {
        // A call cut off by a reload of the editor: say so rather than spin; reopening retries.
        return void setError('The history could not be loaded. Close and open it to try again.');
      }
      if (!res.ok) return void setError(res.error);
      setError(null);
      setMore(res.data.more);
      setVersions((prev) =>
        beforeSeq === null ? res.data.versions : [...(prev ?? []), ...res.data.versions]
      );
    });

  const list = versions ?? [];
  const indexOf = (v: VersionItem) => list.findIndex((x) => x.id === v.id);

  const compareOne = (version: VersionItem) => {
    const pair = defaultPair(list, version.id);
    if (!pair) return void toast.info('This is the only version so far.');
    setComparing({ ...pair, target: canRestore(version, indexOf(version)) ? version : null });
  };

  const comparePicked = () => {
    const [a, b] = picked.map((id) => list.find((v) => v.id === id));
    if (!a || !b) return;
    const pair = orderPair(a, b);
    setComparing({ ...pair, target: indexOf(pair.before) > 0 ? pair.before : null });
  };

  const togglePick = (id: string, on: boolean) =>
    setPicked((prev) =>
      on ? [...prev.filter((p) => p !== id), id].slice(-2) : prev.filter((p) => p !== id)
    );

  return (
    <details
      className='rounded-md border'
      open={open}
      onToggle={(e) => {
        const isOpen = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(isOpen);
        // Loads when first opened; "Load older versions" fetches the rest.
        if (isOpen && versions === null && !loading) {
          setError(null);
          load(null);
        }
      }}
    >
      <summary className='flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-medium'>
        <span className='flex items-center gap-2'>
          <Icons.clock className='size-4' />
          {title}
        </span>
        {versions && (
          <Badge variant='outline'>
            {list.length}
            {more ? '+' : ''} {list.length === 1 && !more ? 'version' : 'versions'}
          </Badge>
        )}
      </summary>
      <div className='grid gap-2 border-t px-3 py-2'>
        {error && (
          <p role='alert' className='text-destructive text-sm'>
            {error}
          </p>
        )}
        {versions === null && !error && <Spinner />}
        {versions && list.length === 0 && (
          <p className='text-muted-foreground text-sm'>No saved versions yet.</p>
        )}
        {list.length > 1 && (
          <div className='flex flex-wrap items-center justify-between gap-2 text-xs'>
            <span className='text-muted-foreground'>Tick two versions to compare them.</span>
            <Button
              type='button'
              size='xs'
              variant='outline'
              disabled={picked.length !== 2}
              onClick={comparePicked}
            >
              Compare selected
            </Button>
          </div>
        )}
        <ol className='grid gap-1'>
          {list.map((version, index) => {
            const restoredFrom = version.restored_from
              ? list.find((v) => v.id === version.restored_from)
              : undefined;
            return (
              <li key={version.id} className='flex items-center gap-2 rounded px-1 py-1 text-sm'>
                <Checkbox
                  aria-label={`Pick v${version.seq} to compare`}
                  checked={picked.includes(version.id)}
                  onCheckedChange={(on: boolean) => togglePick(version.id, on)}
                />
                <span className='min-w-0 flex-1'>
                  <span className={index === 0 ? 'font-medium' : undefined}>
                    {versionLine(version)}
                  </span>
                  {index === 0 && (
                    <Badge variant='secondary' className='ml-2'>
                      Current
                    </Badge>
                  )}
                  {restoredFrom && (
                    <span className='text-muted-foreground ml-2 text-xs'>
                      from v{restoredFrom.seq}
                    </span>
                  )}
                </span>
                <Button type='button' size='xs' variant='ghost' onClick={() => compareOne(version)}>
                  Compare
                </Button>
              </li>
            );
          })}
        </ol>
        {more && (
          <Button
            type='button'
            size='sm'
            variant='outline'
            className='w-fit'
            disabled={loading}
            onClick={() => load(list[list.length - 1]?.seq ?? null)}
          >
            {loading ? 'Loading…' : 'Load older versions'}
          </Button>
        )}
      </div>

      <Dialog open={comparing !== null} onOpenChange={(o: boolean) => !o && setComparing(null)}>
        <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-4xl'>
          {comparing && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Compare v{comparing.before.seq} with v{comparing.after.seq}
                </DialogTitle>
                <DialogDescription>
                  What changed from {eventLabel(comparing.before.event).toLowerCase()} v
                  {comparing.before.seq} to v{comparing.after.seq}.
                </DialogDescription>
              </DialogHeader>
              <VersionCompare kind={kind} before={comparing.before} after={comparing.after} />
              {comparing.target && (
                <DialogFooter>
                  {kind === null ? (
                    // Media has no drafts: a restore applies at once.
                    <ModeButtons
                      draftLabel={`Restore v${comparing.target.seq}`}
                      run={(mode) => restoreVersion(comparing.target!.id, mode)}
                      done={() => {
                        toast.success('Restored.');
                        window.location.reload();
                      }}
                    />
                  ) : (
                    <ModeButtons
                      draftLabel={`Restore v${comparing.target.seq} as draft`}
                      publish={{
                        label: `Restore v${comparing.target.seq} and publish`,
                        title: `Publish v${comparing.target.seq} now?`,
                        text: 'It replaces what is live on the site straight away. Unsaved edits in this editor are lost.'
                      }}
                      run={(mode) => restoreVersion(comparing.target!.id, mode)}
                      done={(mode) => {
                        toast.success(
                          mode === 'publish'
                            ? 'Restored and published.'
                            : 'Restored as a draft. Not live yet.'
                        );
                        window.location.reload();
                      }}
                    />
                  )}
                </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </details>
  );
}

/** Loads two versions (and the names of the images and items they show) and compares them. */
function VersionCompare({
  kind,
  before,
  after
}: {
  kind: EditableKind | null;
  before: VersionItem;
  after: VersionItem;
}) {
  const [data, setData] = useState<{ before: unknown; after: unknown; names: Names } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await getVersionPair(before.id, after.id);
      if (cancelled) return;
      if (!res.ok) return setError(res.error);
      const b = res.data.before?.payload ?? null;
      const a = res.data.after?.payload ?? null;
      const wanted = namesWanted(kind, diffPayload(b, a), b, a);
      const names = wanted.media.length || wanted.refs.length ? await lookupNames(wanted) : null;
      if (cancelled) return;
      setData({ before: b, after: a, names: names?.ok ? names.data : {} });
    })();
    return () => {
      cancelled = true;
    };
  }, [kind, before.id, after.id]);

  if (error) {
    return (
      <p role='alert' className='text-destructive text-sm'>
        {error}
      </p>
    );
  }
  if (!data) return <Spinner />;
  return (
    <CompareView
      kind={kind}
      before={data.before}
      after={data.after}
      names={data.names}
      beforeLabel={`v${before.seq} · ${eventLabel(before.event)}`}
      afterLabel={`v${after.seq} · ${eventLabel(after.event)}`}
    />
  );
}

export type Mode = 'draft' | 'publish';

/**
 * "… as draft" and "… and publish" for a restore or a revert; publishing asks first. Without
 * `publish` there is one button (a draft-mode run). Errors (a conflict, say) stay on screen under
 * the buttons, not only in a toast.
 */
export function ModeButtons({
  draftLabel,
  publish,
  run,
  done,
  size = 'default'
}: {
  draftLabel: string;
  /** The publish button and its confirmation. */
  publish?: { label: string; title: string; text: string };
  run: (mode: Mode) => Promise<ActionResult<unknown>>;
  done: (mode: Mode, data: unknown) => void;
  size?: 'default' | 'sm' | 'xs';
}) {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = (mode: Mode) =>
    start(async () => {
      setConfirming(false);
      const res = await run(mode);
      if (!res.ok) {
        setError(res.error);
        return void toast.error(res.error);
      }
      setError(null);
      done(mode, res.data);
    });

  return (
    <div className='grid justify-items-end gap-2'>
      <div className='flex flex-wrap justify-end gap-2'>
        <Button
          type='button'
          size={size}
          variant='outline'
          disabled={pending}
          onClick={() => go('draft')}
        >
          {draftLabel}
        </Button>
        {publish && (
          <Button type='button' size={size} disabled={pending} onClick={() => setConfirming(true)}>
            {publish.label}
          </Button>
        )}
        {pending && <Spinner />}
      </div>
      {error && (
        <p role='alert' className='text-destructive max-w-prose text-right text-sm'>
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={publish?.title ?? ''}
        confirmLabel='Publish'
        busy={pending}
        onConfirm={() => go('publish')}
      >
        {publish?.text}
      </ConfirmDialog>
    </div>
  );
}

/**
 * Restore buttons for one version in a list (Publishing history, Recently deleted): as a draft or
 * live, or a single "Restore" for an image. The screen refreshes afterwards.
 */
export function RestoreVersionButtons({
  versionId,
  label,
  media = false
}: {
  versionId: string;
  /** What is restored, for the confirmation ("Page: About us"). */
  label: string;
  media?: boolean;
}) {
  const router = useRouter();
  return (
    <ModeButtons
      size='sm'
      draftLabel={media ? 'Restore' : 'Restore as draft'}
      publish={
        media
          ? undefined
          : {
              label: 'Restore and publish',
              title: `Publish ${label} now?`,
              text: 'This version replaces what is live on the site straight away.'
            }
      }
      run={(mode) => restoreVersion(versionId, mode)}
      done={(mode) => {
        toast.success(
          media
            ? 'Image restored.'
            : mode === 'publish'
              ? 'Restored and published.'
              : 'Restored as a draft. Publish it when ready.'
        );
        router.refresh();
      }}
    />
  );
}

/** Revert a whole changeset as drafts or live; opens the new "Revert: …" changeset. */
export function RevertButtons({ changesetId, title }: { changesetId: string; title: string }) {
  const router = useRouter();
  return (
    <ModeButtons
      draftLabel='Revert as drafts'
      publish={{
        label: 'Revert and publish',
        title: `Revert “${title}” and publish?`,
        text: 'Every item it changed goes back to how it was before, live on the site straight away.'
      }}
      run={(mode) => revertChangeset(changesetId, mode)}
      done={(mode, id) => {
        toast.success(
          mode === 'publish'
            ? 'Reverted and published.'
            : 'Reverted as drafts. Publish them when ready.'
        );
        router.push(`/dashboard/changes/${String(id)}`);
      }}
    />
  );
}
