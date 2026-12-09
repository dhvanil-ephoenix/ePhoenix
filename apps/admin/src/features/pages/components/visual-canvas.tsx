'use client';

import {
  ADMIN_SOURCE,
  type LivePreviewDoc,
  type LivePreviewKind
} from '@ephoenix/content/live-preview';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FrameEvent, FrameStatus } from '@/features/preview/frame-link';
import { useFrameRender } from '@/features/preview/use-frame-render';
import { useLiveSession } from '@/features/preview/use-live-session';
import { cn } from '@/lib/utils';
import { CANVAS_DEVICES, canvasFrame, docHas, type CanvasDevice } from '../visual';

/** The space around the page on the canvas. */
const PAD = 24;

const STATUS_LABEL: Record<FrameStatus['state'], string> = {
  connecting: 'Connecting',
  updating: 'Updating',
  ready: 'Up to date',
  error: 'Error'
};

/** The message that outlines a section on the page (or none). */
const highlight = (id: string | null) => ({
  source: ADMIN_SOURCE,
  type: 'highlight',
  sectionId: id?.toLowerCase() ?? null
});

/** A section to bring into view on the canvas (`nonce` tells two requests for it apart). */
export interface CanvasTarget {
  id: string;
  nonce: number;
}

/**
 * The visual editor's canvas: the site's /preview/live page in a frame at the device's width,
 * scaled as a whole to fit, rendering the form as it is a moment after each change (nothing
 * saved). The page is in pick mode, so a click on a section selects it (`onPick`) instead of
 * following a link; the `selected` section is outlined and named on the page. `target` scrolls
 * the page to a section once the page holds it (a section just added appears a moment later).
 */
export function VisualCanvas({
  kind,
  itemKey,
  siteUrl,
  doc,
  device,
  target,
  selected,
  onPick
}: {
  kind: LivePreviewKind;
  itemKey: string;
  siteUrl: string;
  doc: LivePreviewDoc;
  device: CanvasDevice;
  target: CanvasTarget | null;
  selected: string | null;
  /** A section (and, in a custom section, its part) was clicked on the page. */
  onPick: (sectionId: string | null, partId: string | null) => void;
}) {
  const siteOrigin = new URL(siteUrl).origin;
  const frameSrc = new URL('/preview/live', siteUrl).toString();
  const getToken = useLiveSession(kind, itemKey);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const latest = useRef({ onPick, selected, post: (_message: unknown) => {} });
  const onEvent = (event: FrameEvent) => {
    // A (re)loaded page: pick mode on, and the selection outlined.
    if (event.type === 'first-render') {
      latest.current.post({ source: ADMIN_SOURCE, type: 'pick', on: true });
      latest.current.post(highlight(latest.current.selected));
    } else if (event.type === 'select') latest.current.onPick(event.sectionId, event.id);
    else if (event.type === 'select-section') latest.current.onPick(event.sectionId, null);
  };
  const { status, post } = useFrameRender({
    kind,
    siteOrigin,
    frameRef,
    doc,
    getToken,
    onEvent
  });
  useLayoutEffect(() => {
    latest.current = { onPick, selected, post };
  });
  useEffect(() => {
    post(highlight(selected));
  }, [selected, post]);

  // The page the frame finished rendering last: the doc as it was when the frame last became
  // ready. A target is scrolled to once that page holds it, and only once.
  const rendered = useRef<LivePreviewDoc | null>(null);
  const wasReady = useRef(false);
  const done = useRef<number | null>(null);
  useEffect(() => {
    const ready = status.state === 'ready';
    if (ready && !wasReady.current) rendered.current = doc;
    wasReady.current = ready;
    if (!ready || !target || done.current === target.nonce) return;
    if (!docHas(rendered.current, target.id)) return;
    done.current = target.nonce;
    post({
      source: ADMIN_SOURCE,
      type: 'scrollTo',
      sectionId: target.id.toLowerCase(),
      fraction: 0
    });
  }, [status.state, target, doc, post]);

  // The canvas's size, to fit the frame.
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () =>
      setBox({ width: el.clientWidth - PAD * 2, height: el.clientHeight - PAD * 2 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const view = CANVAS_DEVICES.find((d) => d.name === device) ?? CANVAS_DEVICES[0]!;
  const frame = canvasFrame(view.width, box);
  const percent = Math.round(frame.scale * 100);

  return (
    <div
      ref={boxRef}
      className='bg-muted/60 relative min-w-0 flex-1 overflow-hidden'
      style={{ padding: PAD }}
    >
      <div
        className='mx-auto overflow-hidden rounded-md border bg-white shadow-sm'
        style={{
          width: Math.round(frame.width * frame.scale),
          height: Math.max(Math.round(frame.height * frame.scale), 1)
        }}
      >
        {/* Our own site: it needs its scripts and to call its own server, so a sandbox (which
            would need allow-scripts + allow-same-origin) adds nothing. */}
        {/* oxlint-disable-next-line react/iframe-missing-sandbox */}
        <iframe
          ref={frameRef}
          src={frameSrc}
          title={`The page on a ${view.label.toLowerCase()}, ${view.width} pixels wide`}
          className='block border-0 bg-white'
          style={{
            width: frame.width,
            height: Math.max(frame.height, 1),
            transform: frame.scale === 1 ? undefined : `scale(${frame.scale})`,
            transformOrigin: '0 0'
          }}
        />
      </div>
      <p
        className='bg-background/90 text-muted-foreground absolute right-3 bottom-2 flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] tabular-nums shadow-sm'
        title={status.state === 'error' ? status.message : undefined}
      >
        <span
          aria-hidden='true'
          className={cn(
            'size-1.5 rounded-full',
            status.state === 'ready' && 'bg-status-live',
            status.state === 'updating' && 'bg-status-changed animate-pulse',
            status.state === 'connecting' && 'bg-muted-foreground/50',
            status.state === 'error' && 'bg-destructive'
          )}
        />
        <span role='status'>
          {status.state === 'error' ? `Error: ${status.message}` : STATUS_LABEL[status.state]}
        </span>
        <span aria-hidden='true'>·</span>
        {view.width}px{percent !== 100 ? ` at ${percent}%` : ''}
      </p>
    </div>
  );
}
