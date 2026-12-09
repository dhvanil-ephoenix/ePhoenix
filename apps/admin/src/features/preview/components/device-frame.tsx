'use client';

import type { LivePreviewDoc, LivePreviewKind } from '@ephoenix/content/live-preview';
import { useEffect, useRef, type ComponentType, type SVGProps } from 'react';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DeviceId, DeviceView } from '../devices';
import type { FrameEvent, FrameStatus, TokenSource } from '../frame-link';
import { useFrameRender } from '../use-frame-render';

const STATUS_LABEL: Record<FrameStatus['state'], string> = {
  connecting: 'Connecting',
  updating: 'Updating',
  ready: 'Up to date',
  error: 'Error'
};

/**
 * One device: its caption (name, size, status, rotate) and the site's /preview/live frame at the
 * device's CSS size, scaled down as a whole so the page lays out exactly as on the device.
 */
export function DeviceFrame({
  view,
  icon: Icon,
  scale,
  captionHeight,
  frameSrc,
  siteOrigin,
  kind,
  doc,
  getToken,
  focused,
  onFocus,
  onRotate,
  onEvent,
  register
}: {
  view: DeviceView;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  scale: number;
  captionHeight: number;
  frameSrc: string;
  siteOrigin: string | null;
  kind: LivePreviewKind;
  doc: LivePreviewDoc | null;
  getToken: TokenSource;
  focused: boolean;
  onFocus: () => void;
  onRotate: () => void;
  onEvent: (id: DeviceId, event: FrameEvent) => void;
  register: (id: DeviceId, post: ((message: unknown) => void) | null) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const { status, post } = useFrameRender({
    kind,
    siteOrigin,
    frameRef,
    doc,
    getToken,
    onEvent: (event) => onEvent(view.id, event)
  });
  useEffect(() => {
    register(view.id, post);
    return () => register(view.id, null);
  }, [register, view.id, post]);

  const width = Math.round(view.width * scale);
  const height = Math.round(view.height * scale);
  const percent = Math.round(scale * 100);

  return (
    <figure className='m-0 flex shrink-0 flex-col' style={{ width: Math.max(width, 160) }}>
      <figcaption className='flex flex-col justify-center' style={{ height: captionHeight }}>
        <span className='flex items-center gap-1.5 text-xs'>
          <button
            type='button'
            onClick={onFocus}
            aria-pressed={focused}
            title={focused ? 'Show all devices' : `Show only the ${view.label.toLowerCase()}`}
            className='hover:bg-muted -ml-1 flex min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 font-medium'
          >
            <Icon className='size-4 shrink-0' aria-hidden='true' />
            <span className='truncate'>{view.label}</span>
          </button>
          <span
            role='img'
            aria-label={
              status.state === 'error' ? `Error: ${status.message}` : STATUS_LABEL[status.state]
            }
            title={status.state === 'error' ? status.message : STATUS_LABEL[status.state]}
            className={cn(
              'size-1.5 shrink-0 rounded-full',
              status.state === 'ready' && 'bg-status-live',
              status.state === 'updating' && 'bg-status-changed animate-pulse',
              status.state === 'connecting' && 'bg-muted-foreground/50',
              status.state === 'error' && 'bg-destructive'
            )}
          />
          {view.rotatable ? (
            <Button
              type='button'
              variant='ghost'
              size='icon-xs'
              className='ml-auto'
              aria-pressed={view.rotated}
              aria-label={`Turn the ${view.label.toLowerCase()} ${view.rotated ? 'upright' : 'sideways'}`}
              title={view.rotated ? 'Portrait' : 'Landscape'}
              onClick={onRotate}
            >
              <Icons.rotate aria-hidden='true' />
            </Button>
          ) : null}
        </span>
        <span className='text-muted-foreground text-[11px] tabular-nums'>
          {view.width} × {view.height}
          {percent !== 100 ? ` · ${percent}%` : ''}
        </span>
      </figcaption>
      <div
        className='overflow-hidden rounded-lg border bg-white shadow-sm'
        style={{ width, height }}
      >
        {/* Our own site: it needs its scripts and to call its own server, so a sandbox (which
            would need allow-scripts + allow-same-origin) adds nothing. */}
        {/* oxlint-disable-next-line react/iframe-missing-sandbox */}
        <iframe
          ref={frameRef}
          src={frameSrc}
          title={`${view.label} preview, ${view.width} pixels wide`}
          className='block border-0 bg-white'
          style={{
            width: view.width,
            height: view.height,
            transform: scale === 1 ? undefined : `scale(${scale})`,
            transformOrigin: '0 0'
          }}
        />
      </div>
      {status.state === 'error' ? (
        <p className='text-destructive mt-1.5 text-xs' style={{ maxWidth: width }}>
          {status.message}
        </p>
      ) : null}
    </figure>
  );
}
