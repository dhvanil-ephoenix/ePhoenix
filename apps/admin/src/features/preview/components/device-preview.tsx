'use client';

import {
  ADMIN_SOURCE,
  type LivePreviewDoc,
  type LivePreviewKind
} from '@ephoenix/content/live-preview';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import {
  clampWidth,
  CUSTOM_LIMITS,
  DEFAULT_SETTINGS,
  deviceViews,
  readSettings,
  scaleFor,
  ZOOMS,
  type DeviceId,
  type PreviewSettings,
  type Zoom
} from '../devices';
import type { FrameEvent } from '../frame-link';
import { usePreviewTabChannel } from '../use-preview-channel';
import { useLiveSession } from '../use-live-session';
import { editorWindowName, focusOrOpen } from '../windows';
import { DeviceFrame } from './device-frame';

const SETTINGS_KEY = 'ephx-device-preview';
/** Space between devices, and the height of each device's caption row. */
const GAP = 24;
const CAPTION = 44;

const DEVICE_ICONS: Record<DeviceId, (typeof Icons)[keyof typeof Icons]> = {
  phone: Icons.devicePhone,
  tablet: Icons.deviceTablet,
  laptop: Icons.deviceLaptop,
  desktop: Icons.deviceDesktop,
  custom: Icons.adjustments
};
const DEVICE_LABELS: Record<DeviceId, string> = {
  phone: 'Phone',
  tablet: 'Tablet',
  laptop: 'Laptop',
  desktop: 'Desktop',
  custom: 'Custom'
};
const ZOOM_LABELS: Record<Zoom, string> = { fit: 'Fit', '50': '50%', '75': '75%', '100': '100%' };

/**
 * The device preview tab: the page as the editor has it now, on several devices side by side, each
 * a /preview/live frame at the device's real CSS width (so the site's own breakpoints apply),
 * scaled to fit. The document comes from the editor tab over a BroadcastChannel as you type; with
 * no editor open it shows the saved version. Scrolling one device moves the others to the same
 * section; in pick mode a click on a section opens it in the editor.
 */
export function DevicePreview({
  kind,
  itemKey,
  title,
  siteUrl,
  editHref,
  livePath,
  saved
}: {
  kind: LivePreviewKind;
  itemKey: string;
  title: string;
  siteUrl: string | null;
  editHref: string;
  /** The published page's path, when it is live. */
  livePath: string | null;
  /** The saved version (draft, else live), shown until an editor sends its own. */
  saved: LivePreviewDoc | null;
}) {
  const siteOrigin = siteUrl ? new URL(siteUrl).origin : null;
  const frameSrc = siteUrl ? new URL('/preview/live', siteUrl).toString() : null;
  const channel = usePreviewTabChannel(kind, itemKey);
  const doc = channel.doc ?? saved;
  const getToken = useLiveSession(kind, itemKey);

  // Remembered between visits; read after mount so the server render matches.
  const [settings, setSettings] = useState<PreviewSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setSettings(readSettings(window.localStorage.getItem(SETTINGS_KEY)));
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings, loaded]);
  const update = (patch: Partial<PreviewSettings>) => setSettings((s) => ({ ...s, ...patch }));

  const [focused, setFocused] = useState<DeviceId | null>(null);
  const [picking, setPicking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [customDraft, setCustomDraft] = useState(String(DEFAULT_SETTINGS.customWidth));
  useEffect(() => setCustomDraft(String(settings.customWidth)), [settings.customWidth]);

  // The canvas size, for "fit".
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const measure = () => {
      const style = getComputedStyle(el);
      setCanvas({
        width: el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        height: el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const views = deviceViews(settings, focused);
  const scale = scaleFor(focused ? 'fit' : settings.zoom, views, canvas, {
    gap: GAP,
    chrome: CAPTION
  });

  // Each frame's way in, to relay scrolls, pick mode and reveals.
  const frames = useRef(new Map<DeviceId, (message: unknown) => void>());
  const register = useCallback((id: DeviceId, post: ((message: unknown) => void) | null) => {
    if (post) frames.current.set(id, post);
    else frames.current.delete(id);
  }, []);
  const broadcast = useCallback((message: unknown, except?: DeviceId) => {
    for (const [id, post] of frames.current) if (id !== except) post(message);
  }, []);

  const latest = useRef({ sync: settings.sync, picking, reveal: channel.reveal });
  useLayoutEffect(() => {
    latest.current = { sync: settings.sync, picking, reveal: channel.reveal };
  });

  useEffect(() => {
    broadcast({ source: ADMIN_SOURCE, type: 'pick', on: picking });
  }, [picking, broadcast]);
  useEffect(() => {
    if (channel.reveal) broadcast({ source: ADMIN_SOURCE, type: 'reveal', id: channel.reveal.id });
  }, [channel.reveal, broadcast]);

  const { select, share } = channel;
  const onFrameEvent = useCallback(
    (id: DeviceId, event: FrameEvent) => {
      if (event.type === 'scroll') {
        if (latest.current.sync)
          broadcast(
            {
              source: ADMIN_SOURCE,
              type: 'scrollTo',
              sectionId: event.sectionId,
              fraction: event.fraction
            },
            id
          );
      } else if (event.type === 'select' || event.type === 'select-section') {
        select(event.sectionId, event.type === 'select' ? event.id : null);
        toast.success('Opened in the editor.', {
          action: { label: 'Go there', onClick: () => toEditor() }
        });
      } else if (event.type === 'first-render') {
        // A (re)loaded frame: bring it up to date with pick mode and the part being edited.
        const post = frames.current.get(id);
        post?.({ source: ADMIN_SOURCE, type: 'pick', on: latest.current.picking });
        const reveal = latest.current.reveal;
        if (reveal) post?.({ source: ADMIN_SOURCE, type: 'reveal', id: reveal.id });
      }
    },
    // toEditor only reads props that never change for this tab.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [broadcast, select]
  );

  const toEditor = () => {
    if (!focusOrOpen(editorWindowName(itemKey), editHref)) window.location.href = editHref;
  };

  const startShare = () => {
    setSharing(true);
    share();
  };

  const toggleRotate = (id: DeviceId) =>
    update({
      rotated: settings.rotated.includes(id)
        ? settings.rotated.filter((r) => r !== id)
        : [...settings.rotated, id]
    });

  const editorNote =
    channel.state === 'connected'
      ? null
      : channel.state === 'closed'
        ? 'The editor was closed. This shows its last changes, which may not be saved.'
        : channel.state === 'absent'
          ? saved
            ? 'The editor is not open, so this is the saved version. Open the editor to see changes as you type.'
            : 'Nothing is saved yet. Open the editor to preview it as you type.'
          : null;

  return (
    <div className='bg-muted/40 flex h-svh flex-col'>
      <header className='bg-background flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2'>
        <div className='flex min-w-0 items-center gap-2'>
          <Button type='button' variant='ghost' size='sm' onClick={toEditor}>
            <Icons.chevronLeft className='size-4' aria-hidden='true' />
            Editor
          </Button>
          <h1 className='truncate text-sm font-medium' title={title}>
            {doc?.title || title || 'Untitled'}
          </h1>
          <EditorBadge state={channel.state} />
        </div>

        <ToggleGroup
          aria-label='Devices'
          variant='outline'
          size='sm'
          spacing={0}
          multiple
          value={settings.shown}
          onValueChange={(next) => {
            const shown = next.filter((v): v is DeviceId => v in DEVICE_LABELS);
            // At least one device stays on.
            if (shown.length) update({ shown });
            setFocused(null);
          }}
        >
          {(Object.keys(DEVICE_LABELS) as DeviceId[]).map((id) => {
            const Icon = DEVICE_ICONS[id];
            return (
              <ToggleGroupItem key={id} value={id} aria-label={DEVICE_LABELS[id]}>
                <Icon className='size-4' aria-hidden='true' />
                <span className='hidden lg:inline'>{DEVICE_LABELS[id]}</span>
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>

        {settings.shown.includes('custom') ? (
          <div className='flex items-center gap-1.5 text-xs'>
            <label htmlFor='custom-width' className='text-muted-foreground'>
              Custom width
            </label>
            <Input
              id='custom-width'
              type='number'
              inputMode='numeric'
              min={CUSTOM_LIMITS.min}
              max={CUSTOM_LIMITS.max}
              step={10}
              className='h-7 w-20 text-xs tabular-nums'
              value={customDraft}
              onChange={(e) => setCustomDraft(e.target.value)}
              onBlur={() => update({ customWidth: clampWidth(Number(customDraft)) })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') update({ customWidth: clampWidth(Number(customDraft)) });
              }}
            />
            <span className='text-muted-foreground'>px</span>
          </div>
        ) : null}

        <div className='ml-auto flex flex-wrap items-center gap-2'>
          <ToggleGroup
            aria-label='Zoom'
            variant='outline'
            size='sm'
            spacing={0}
            value={[focused ? 'fit' : settings.zoom]}
            onValueChange={(next) => {
              const zoom = next[0] as Zoom | undefined;
              if (zoom && ZOOMS.includes(zoom)) update({ zoom });
            }}
          >
            {ZOOMS.map((zoom) => (
              <ToggleGroupItem key={zoom} value={zoom} disabled={focused !== null}>
                {ZOOM_LABELS[zoom]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Toggle
            variant='outline'
            size='sm'
            pressed={settings.sync}
            onPressedChange={(sync) => update({ sync })}
            title='Scrolling one device moves the others to the same section'
          >
            <Icons.syncScroll className='size-4' aria-hidden='true' />
            Sync scroll
          </Toggle>
          <Toggle
            variant='outline'
            size='sm'
            pressed={picking}
            onPressedChange={setPicking}
            title='Click a section in any device to open it in the editor (or Alt-click any time)'
          >
            <Icons.pick className='size-4' aria-hidden='true' />
            Pick
          </Toggle>
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={channel.state !== 'connected'}
            title={
              channel.state === 'connected'
                ? 'Save a draft and get a link for someone without admin access'
                : 'Open the editor to share a draft'
            }
            onClick={startShare}
          >
            <Icons.share className='size-4' aria-hidden='true' />
            Share draft
          </Button>
          {siteUrl && livePath ? (
            <Button
              type='button'
              variant='ghost'
              size='sm'
              nativeButton={false}
              render={
                <a
                  href={new URL(livePath, siteUrl).toString()}
                  target='_blank'
                  rel='noopener noreferrer'
                  aria-label='Open the live page in a new tab'
                  title='Open the live page in a new tab'
                />
              }
            >
              <Icons.openExternal className='size-4' aria-hidden='true' />
              Live page
            </Button>
          ) : null}
        </div>
      </header>

      {editorNote ? (
        <div
          role='status'
          className='bg-status-changed/10 flex flex-wrap items-center gap-3 border-b px-4 py-2 text-xs'
        >
          <span>{editorNote}</span>
          <Button type='button' variant='outline' size='xs' onClick={toEditor}>
            Open the editor
          </Button>
        </div>
      ) : null}

      <main
        ref={canvasRef}
        aria-label='Devices'
        className={cn(
          'min-h-0 flex-1 overflow-auto p-6',
          focused || settings.zoom === 'fit' ? 'flex justify-center' : ''
        )}
      >
        {!frameSrc ? (
          <p className='text-muted-foreground m-auto text-sm'>
            Set NEXT_PUBLIC_SITE_URL to see a preview.
          </p>
        ) : (
          <div className='flex w-max items-start' style={{ gap: GAP }}>
            {views.map((view) => (
              <DeviceFrame
                key={view.id}
                view={view}
                icon={DEVICE_ICONS[view.id]}
                scale={scale}
                captionHeight={CAPTION}
                frameSrc={frameSrc}
                siteOrigin={siteOrigin}
                kind={kind}
                doc={doc}
                getToken={getToken}
                focused={focused === view.id}
                onFocus={() => setFocused((f) => (f === view.id ? null : view.id))}
                onRotate={() => toggleRotate(view.id)}
                onEvent={onFrameEvent}
                register={register}
              />
            ))}
          </div>
        )}
      </main>

      <ShareDialog open={sharing} onOpenChange={setSharing} result={channel.shared} />
    </div>
  );
}

function EditorBadge({ state }: { state: ReturnType<typeof usePreviewTabChannel>['state'] }) {
  const label =
    state === 'connected'
      ? 'Live from the editor'
      : state === 'waiting'
        ? 'Connecting…'
        : state === 'closed'
          ? 'Editor closed'
          : 'Saved version';
  return (
    <span
      aria-live='polite'
      className='text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs'
    >
      <span
        aria-hidden='true'
        className={cn(
          'size-1.5 rounded-full',
          state === 'connected' ? 'bg-status-live' : 'bg-muted-foreground/50'
        )}
      />
      {label}
    </span>
  );
}

async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success('Link copied.');
  } catch {
    toast.error('Could not copy: select the link and copy it.');
  }
}

function ShareDialog({
  open,
  onOpenChange,
  result
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result: { url: string | null; error: string | null } | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Share the draft</DialogTitle>
          <DialogDescription>
            Your changes are saved as a draft (not published). Anyone with this link can see the
            draft for 30 minutes.
          </DialogDescription>
        </DialogHeader>
        {!result ? (
          <p className='text-muted-foreground text-sm'>Saving the draft…</p>
        ) : result.url ? (
          <Input
            readOnly
            value={result.url}
            aria-label='Draft link'
            onFocus={(e) => e.target.select()}
          />
        ) : (
          <p className='text-destructive text-sm'>
            {result.error ?? 'The draft could not be saved.'}
          </p>
        )}
        <DialogFooter>
          {result?.url ? (
            <>
              <Button
                type='button'
                variant='outline'
                nativeButton={false}
                render={
                  <a
                    href={result.url}
                    target='_blank'
                    rel='noopener noreferrer'
                    aria-label='Open the draft in a new tab'
                  />
                }
              >
                <Icons.openExternal className='size-4' aria-hidden='true' />
                Open
              </Button>
              <Button type='button' onClick={() => void copyLink(result.url!)}>
                <Icons.copy className='size-4' aria-hidden='true' />
                Copy link
              </Button>
            </>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
