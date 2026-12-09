'use client';

import type { LivePreviewDoc, LivePreviewKind } from '@ephoenix/content/live-preview';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { FrameLink, type FrameEvent, type FrameStatus, type TokenSource } from './frame-link';

/**
 * Drives one site /preview/live frame: renders `doc` in it whenever it changes (once the frame is
 * ready) and reports the frame's status and events. Only messages from that frame's window, at the
 * site's origin, are taken.
 */
export function useFrameRender({
  kind,
  siteOrigin,
  frameRef,
  doc,
  getToken,
  onEvent
}: {
  kind: LivePreviewKind;
  siteOrigin: string | null;
  frameRef: RefObject<HTMLIFrameElement | null>;
  doc: LivePreviewDoc | null;
  getToken: TokenSource;
  onEvent: (event: FrameEvent) => void;
}) {
  const [status, setStatus] = useState<FrameStatus>({ state: 'connecting' });
  // The latest props, for the link (made once) and the listener.
  const latest = useRef({ onEvent, getToken, siteOrigin });
  useLayoutEffect(() => {
    latest.current = { onEvent, getToken, siteOrigin };
  });

  // Made on first use, in an effect or handler, never while rendering.
  const linkRef = useRef<FrameLink | null>(null);
  const getLink = useCallback(
    () => (linkRef.current ??= linkFor(kind, latest, frameRef, setStatus)),
    // The link is made once per frame; its kind and frame never change for it.
    // oxlint-disable-next-line react/memo-dependencies
    [kind, frameRef]
  );

  useEffect(() => {
    getLink().setDoc(doc);
  }, [getLink, doc]);

  useEffect(() => {
    if (!siteOrigin) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== siteOrigin || event.source !== frameRef.current?.contentWindow) return;
      getLink().receive(event.data);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [getLink, siteOrigin, frameRef]);

  const post = useCallback((message: unknown) => getLink().send(message), [getLink]);
  return { status, post };
}

type Latest = RefObject<{
  onEvent: (event: FrameEvent) => void;
  getToken: TokenSource;
  siteOrigin: string | null;
}>;

/** The frame's link, reading the latest props when it is used (never while rendering). */
function linkFor(
  kind: LivePreviewKind,
  latest: Latest,
  frameRef: RefObject<HTMLIFrameElement | null>,
  setStatus: (status: FrameStatus) => void
) {
  return new FrameLink({
    kind,
    getToken: (force) => latest.current.getToken(force),
    post: (message) => {
      const origin = latest.current.siteOrigin;
      if (origin) frameRef.current?.contentWindow?.postMessage(message, origin);
    },
    onStatus: setStatus,
    onEvent: (event) => latest.current.onEvent(event)
  });
}
