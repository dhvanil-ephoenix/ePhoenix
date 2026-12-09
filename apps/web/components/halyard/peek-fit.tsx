'use client';

import { useEffect } from 'react';

const GUTTER = 16;
/** The fixed header's height: a card that would rise under it opens below its link instead. */
const HEADER = 76;
let installed = false;

/** Fits a peek card to the window as its link is hovered or focused. */
function fit(peek: HTMLElement) {
  const card = peek.querySelector<HTMLElement>('.peek__card');
  if (!card) return;
  peek.style.setProperty('--peek-x', '0px');
  peek.removeAttribute('data-below');
  const link = peek.getBoundingClientRect();
  const width = card.offsetWidth;
  const height = card.offsetHeight;
  const centre = link.left + link.width / 2;
  const left = centre - width / 2;
  const right = centre + width / 2;
  const limit = document.documentElement.clientWidth - GUTTER;
  const shift = left < GUTTER ? GUTTER - left : right > limit ? limit - right : 0;
  peek.style.setProperty('--peek-x', `${Math.round(shift)}px`);
  if (link.top - height - 14 < HEADER) peek.setAttribute('data-below', '');
}

/**
 * Installs one delegated listener for every peek link on the page (once per document); renders
 * nothing. Before hydration a card simply opens centred above its link.
 */
export function PeekFit() {
  useEffect(() => {
    if (installed) return;
    installed = true;
    const onEnter = (event: Event) => {
      const target = event.target;
      const peek = target instanceof Element ? target.closest('.hx-peek') : null;
      if (peek instanceof HTMLElement) fit(peek);
    };
    document.addEventListener('pointerover', onEnter, { passive: true });
    document.addEventListener('focusin', onEnter);
    return () => {
      installed = false;
      document.removeEventListener('pointerover', onEnter);
      document.removeEventListener('focusin', onEnter);
    };
  }, []);
  return null;
}
