'use client';

import { ADMIN_SOURCE, PREVIEW_SOURCE } from '@ephoenix/content/live-preview';
import { useEffect } from 'react';
import { placeAt, scrollFor, sectionMarks, sectionOf } from '@/lib/preview-scroll';

export { ADMIN_SOURCE, PREVIEW_SOURCE };

/** After the admin moves this frame, its own scroll events are not reported for this long. */
const QUIET_MS = 160;

/**
 * In a preview framed by the admin, the page talks to the admin:
 * - custom sections' parts (marked with data-edit-id) are pickable: hovering outlines one,
 *   clicking one tells the admin which (it selects it in the builder), and the admin can ask the
 *   preview to show the part being edited (`reveal`);
 * - where the reader is goes out as `scroll` (a section and how far into it), and `scrollTo`
 *   moves there, so the admin can keep several device frames at the same place;
 * - in pick mode (`pick`, or with Alt held) a click on any section tells the admin which
 *   (`select-section`) instead of following a link;
 * - `highlight` outlines the section the visual editor has selected (data-edit-selected), and
 *   keeps it outlined as the page re-renders under it.
 * The messages carry only ids and positions. Outside a frame this does nothing. Messages are only
 * taken from, and only sent to, the admin's origin (NEXT_PUBLIC_ADMIN_URL); without one
 * configured, nothing is accepted and the bridge stays idle.
 */
export function EditBridge({ adminOrigin }: { adminOrigin: string | null }) {
  useEffect(() => {
    if (window.parent === window || !adminOrigin) return;
    const toAdmin = (message: unknown) => window.parent.postMessage(message, adminOrigin);
    const root = document.documentElement;
    root.setAttribute('data-edit-bridge', '');
    let picking = false;
    let quietUntil = 0;
    let frame = 0;
    // The visual editor's selected section, outlined (again after each re-render of the page).
    let selected: string | null = null;
    const highlight = () => {
      const target = selected
        ? document.querySelector(`main [data-edit-section="${CSS.escape(selected)}"]`)
        : null;
      for (const el of document.querySelectorAll('[data-edit-selected]'))
        if (el !== target) el.removeAttribute('data-edit-selected');
      if (target && !target.hasAttribute('data-edit-selected'))
        target.setAttribute('data-edit-selected', '');
    };
    const rerendered = new MutationObserver(() => {
      if (selected) highlight();
    });
    rerendered.observe(document.body, { childList: true, subtree: true });

    const mark = (target: Element | null) => {
      for (const el of document.querySelectorAll('[data-edit-active]'))
        el.removeAttribute('data-edit-active');
      target?.setAttribute('data-edit-active', '');
    };
    const scrollEnd = () => Math.max(root.scrollHeight - window.innerHeight, 0);

    const onClick = (event: MouseEvent) => {
      const el = event.target instanceof Element ? event.target : null;
      if (!el) return;
      const part = el.closest('.hx-custom [data-edit-id]:not(.hx-custom)');
      const custom = part?.closest('.hx-custom[data-edit-id]');
      if (part && custom) {
        event.preventDefault();
        event.stopPropagation();
        mark(part);
        toAdmin({
          source: PREVIEW_SOURCE,
          type: 'select',
          sectionId: custom.getAttribute('data-edit-id'),
          id: part.getAttribute('data-edit-id')
        });
        return;
      }
      if (!picking && !event.altKey) return;
      const sectionId = sectionOf(el);
      if (!sectionId) return;
      event.preventDefault();
      event.stopPropagation();
      toAdmin({ source: PREVIEW_SOURCE, type: 'select-section', sectionId });
    };

    const report = () => {
      frame = 0;
      if (performance.now() < quietUntil) return;
      const place = placeAt(window.scrollY, sectionMarks(document), scrollEnd());
      toAdmin({ source: PREVIEW_SOURCE, type: 'scroll', ...place });
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(report);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== adminOrigin) return;
      const data = event.data as Record<string, unknown> | null;
      if (data?.source !== ADMIN_SOURCE) return;
      if (data.type === 'reveal' && typeof data.id === 'string') {
        const target = document.querySelector(`[data-edit-id="${CSS.escape(data.id)}"]`);
        if (!target) return;
        mark(target);
        target.scrollIntoView({ block: 'center' });
      } else if (
        data.type === 'highlight' &&
        (data.sectionId === null || typeof data.sectionId === 'string')
      ) {
        selected = data.sectionId;
        highlight();
      } else if (data.type === 'pick' && typeof data.on === 'boolean') {
        picking = data.on;
        root.toggleAttribute('data-preview-pick', picking);
      } else if (
        data.type === 'scrollTo' &&
        (data.sectionId === null || typeof data.sectionId === 'string') &&
        typeof data.fraction === 'number'
      ) {
        const top = scrollFor(
          { sectionId: data.sectionId, fraction: data.fraction },
          sectionMarks(document),
          scrollEnd()
        );
        if (top === null) return;
        quietUntil = performance.now() + QUIET_MS;
        window.scrollTo({ top, behavior: 'instant' });
      }
    };

    document.addEventListener('click', onClick, true);
    window.addEventListener('message', onMessage);
    window.addEventListener('scroll', onScroll, { passive: true });
    // Tell the admin the preview is ready (to render, reveal and scroll).
    toAdmin({ source: PREVIEW_SOURCE, type: 'ready' });
    return () => {
      root.removeAttribute('data-edit-bridge');
      root.removeAttribute('data-preview-pick');
      rerendered.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('scroll', onScroll);
    };
  }, [adminOrigin]);
  return null;
}
