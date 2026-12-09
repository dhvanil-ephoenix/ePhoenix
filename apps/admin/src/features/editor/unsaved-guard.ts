'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * Where a click on this link would take the editor away to, or null when it stays (a new tab, a
 * download, another site, which `beforeunload` covers, or the same page).
 */
export function leaveTarget(
  link: { href: string; target?: string | null; download?: boolean },
  current: string
): string | null {
  if ((link.target && link.target !== '_self') || link.download) return null;
  let url: URL;
  let here: URL;
  try {
    here = new URL(current);
    url = new URL(link.href, here);
  } catch {
    return null;
  }
  if (url.origin !== here.origin) return null;
  if (url.pathname === here.pathname && url.search === here.search) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * While there are unsaved edits: the browser asks before a reload or closing the tab, and a click
 * on any link in the admin is held until the editor confirms leaving (`pending`, `stay`, `leave`).
 */
export function useUnsavedGuard(dirty: boolean) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const leaving = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      // Older browsers need a return value to show the prompt.
      event.returnValue = '';
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const to = leaveTarget(
        { href: anchor.href, target: anchor.target, download: anchor.hasAttribute('download') },
        window.location.href
      );
      if (!to) return;
      // Capture phase on the document runs before React's root listener, so next/link never sees it.
      event.preventDefault();
      event.stopPropagation();
      setPending(to);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  return {
    pending,
    stay: () => setPending(null),
    leave: () => {
      const to = pending;
      setPending(null);
      if (!to) return;
      leaving.current = true;
      // Dashboard pages navigate in place; anything else (/logout is a route handler) loads fully.
      if (to.startsWith('/dashboard')) router.push(to);
      else window.location.assign(to);
    }
  };
}
