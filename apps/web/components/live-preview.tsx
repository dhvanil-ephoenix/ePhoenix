'use client';

import {
  ADMIN_SOURCE,
  PREVIEW_SOURCE,
  type RenderedMessage,
  type RenderMessage
} from '@ephoenix/content/live-preview';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { renderLivePreview } from '@/app/preview/live/actions';
import { LIVE_ATTRIBUTE } from '@/lib/motion';
import { EditBridge } from './custom/edit-bridge';
import { PageReady } from './motion-kit';

/**
 * The live preview frame's receiver. The admin posts the page as the editor holds it; this asks
 * the server to render it and swaps the result in place: no reload, the scroll position stays,
 * and the last good render stays up while the next one is on its way. Only the newest request
 * waiting is kept, so fast typing never queues up stale renders. Each finished render is reported
 * back (`rendered`), which is how the admin knows the preview is up to date or why it is not.
 */
export function LivePreview({ adminOrigin }: { adminOrigin: string | null }) {
  const [node, setNode] = useState<ReactNode>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = useRef<RenderMessage | null>(null);
  const busy = useRef(false);

  // Scroll motion is set up once per page and would replay on every update; in an editing
  // preview the sections simply show as they settle (before the motion kit looks).
  useLayoutEffect(() => {
    document.documentElement.removeAttribute(LIVE_ATTRIBUTE);
  }, []);

  useEffect(() => {
    if (window.parent === window || !adminOrigin) return;
    const reply = (message: RenderedMessage) => window.parent.postMessage(message, adminOrigin);

    const pump = async () => {
      if (busy.current || !waiting.current) return;
      const next = waiting.current;
      waiting.current = null;
      busy.current = true;
      try {
        const res = await renderLivePreview({
          session: next.session,
          kind: next.kind,
          doc: next.doc
        });
        if (res.ok) {
          setNode(res.node);
          setProblem(null);
          reply({ source: PREVIEW_SOURCE, type: 'rendered', seq: next.seq, ok: true });
        } else {
          // An expired session is renewed by the admin and resent; anything else is shown.
          if (res.code !== 'expired') setProblem(res.error);
          reply({
            source: PREVIEW_SOURCE,
            type: 'rendered',
            seq: next.seq,
            ok: false,
            code: res.code,
            error: res.error
          });
        }
      } catch {
        reply({
          source: PREVIEW_SOURCE,
          type: 'rendered',
          seq: next.seq,
          ok: false,
          code: 'unavailable',
          error: 'The website could not render the preview.'
        });
      } finally {
        busy.current = false;
        void pump();
      }
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== adminOrigin) return;
      const data = event.data as Partial<RenderMessage> | null;
      if (data?.source !== ADMIN_SOURCE || data.type !== 'render' || typeof data.seq !== 'number')
        return;
      waiting.current = data as RenderMessage;
      void pump();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [adminOrigin]);

  return (
    <>
      {/* Click-to-select for custom sections, and the `ready` the admin answers with a render. */}
      <EditBridge adminOrigin={adminOrigin} />
      <main id='main' tabIndex={-1} aria-busy={node === null}>
        {problem ? (
          <p role='alert' style={{ padding: 24, font: '14px system-ui, sans-serif' }}>
            {problem}
          </p>
        ) : null}
        {node ??
          (adminOrigin ? null : (
            <p style={{ padding: 24, font: '14px system-ui, sans-serif' }}>
              The live preview only works inside the admin (NEXT_PUBLIC_ADMIN_URL is not set).
            </p>
          ))}
        <PageReady />
      </main>
    </>
  );
}
