'use client';

import { useEffect, useRef, type ReactNode } from 'react';

const GUTTER = 16;
/** The fixed header's height: a card that would rise under it opens below its target instead. */
const HEADER = 76;
/** How long a card waits before closing, so the pointer can travel from its target onto it. */
const LINGER = 180;

/**
 * A floating card layer for a section. The cards are rendered once (hidden) inside it, each
 * `[data-peek-for="key"]`; hovering or focusing a target (`[data-<attr>="key"]`) shows its card
 * above the target (below when there is no room), kept inside the window, centred on the target
 * or, with `follow`, on the pointer as it moves along. The card stays open while the pointer is
 * on it, so its button can be used, and the section is marked `data-peeking` meanwhile (a moving
 * band pauses). The layer sits outside any clipped lane, so nothing cuts the card off.
 */
export function PeekLayer({
  attr = 'client',
  follow = false,
  children
}: {
  /** The data attribute (without `data-`) that marks targets and holds their card's key. */
  attr?: string;
  /** Centre the card on the pointer rather than on the target. */
  follow?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = ref.current;
    const section = layer?.closest('section');
    if (!layer || !section) return;
    const selector = `[data-${attr}]`;
    let open: HTMLElement | null = null;
    let target: HTMLElement | null = null;
    let timer = 0;

    const cardFor = (key: string) =>
      layer.querySelector<HTMLElement>(`[data-peek-for="${CSS.escape(key)}"]`);

    const close = () => {
      if (open) open.hidden = true;
      open = null;
      target = null;
      section.removeAttribute('data-peeking');
    };

    const place = (card: HTMLElement, at: DOMRect, x: number | null) => {
      const box = section.getBoundingClientRect();
      const width = card.offsetWidth;
      const height = card.offsetHeight;
      const centre = x ?? at.left + at.width / 2;
      const limit = document.documentElement.clientWidth - GUTTER - width;
      const left = Math.min(Math.max(GUTTER, centre - width / 2), limit);
      const below = at.top - height - 12 < HEADER;
      const top = below ? at.bottom + 12 : at.top - height - 12;
      card.style.left = `${Math.round(left - box.left)}px`;
      card.style.top = `${Math.round(top - box.top)}px`;
      card.toggleAttribute('data-below', below);
    };

    const show = (element: HTMLElement, x: number | null) => {
      const key = element.getAttribute(`data-${attr}`);
      const card = key ? cardFor(key) : null;
      if (!card) return;
      window.clearTimeout(timer);
      if (open && open !== card) open.hidden = true;
      card.hidden = false;
      open = card;
      target = element;
      section.setAttribute('data-peeking', '');
      place(card, element.getBoundingClientRect(), follow ? x : null);
    };

    const enter = (event: Event) => {
      const node = event.target instanceof Element ? event.target : null;
      const element = node?.closest<HTMLElement>(selector);
      if (element && section.contains(element)) {
        show(element, event instanceof PointerEvent ? event.clientX : null);
      } else if (node?.closest('[data-peek-for]')) {
        window.clearTimeout(timer);
      }
    };
    const move = (event: PointerEvent) => {
      if (!follow || !open || !target) return;
      const node = event.target instanceof Element ? event.target : null;
      if (node?.closest(selector) !== target) return;
      place(open, target.getBoundingClientRect(), event.clientX);
    };
    const leave = (event: Event) => {
      const next = (event as PointerEvent | FocusEvent).relatedTarget;
      if (
        next instanceof Element &&
        section.contains(next) &&
        (next.closest(selector) || next.closest('[data-peek-for]'))
      ) {
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(close, LINGER);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open) close();
    };

    section.addEventListener('pointerover', enter);
    section.addEventListener('pointermove', move, { passive: true });
    section.addEventListener('pointerout', leave);
    section.addEventListener('focusin', enter);
    section.addEventListener('focusout', leave);
    document.addEventListener('keydown', escape);
    return () => {
      window.clearTimeout(timer);
      section.removeEventListener('pointerover', enter);
      section.removeEventListener('pointermove', move);
      section.removeEventListener('pointerout', leave);
      section.removeEventListener('focusin', enter);
      section.removeEventListener('focusout', leave);
      document.removeEventListener('keydown', escape);
    };
  }, [attr, follow]);

  return (
    <div ref={ref} className='clientpeek__layer'>
      {children}
    </div>
  );
}

/** The client logo sections' layer: cards centred on the hovered logo. */
export function ClientPeekLayer({ children }: { children: ReactNode }) {
  return <PeekLayer attr='client'>{children}</PeekLayer>;
}
