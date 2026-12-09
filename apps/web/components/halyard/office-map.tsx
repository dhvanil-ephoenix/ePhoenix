'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * The offices section's hover link (offices.tsx): the office under the pointer or focus, a card
 * or its pin, both carry `data-office`, is marked `data-active` on every element with that index,
 * so its pin lifts and shows the city while its card draws its rule; the rest dim. The listeners
 * are delegated from this wrapper, so the cards and the map stay server-rendered.
 */
export function OfficeMap({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const pick = (event: Event) => {
      const office = (event.target as Element | null)?.closest?.('[data-office]');
      setActive(office ? office.getAttribute('data-office') : null);
    };
    const leave = () => setActive(null);
    const blur = (event: FocusEvent) => {
      if (!el.contains(event.relatedTarget as Node | null)) setActive(null);
    };
    el.addEventListener('pointerover', pick);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('focusin', pick);
    el.addEventListener('focusout', blur);
    return () => {
      el.removeEventListener('pointerover', pick);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('focusin', pick);
      el.removeEventListener('focusout', blur);
    };
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    for (const node of el.querySelectorAll<HTMLElement>('[data-office]')) {
      node.toggleAttribute('data-active', node.dataset.office === active);
    }
  }, [active]);

  return (
    <div ref={root} className='offices__body' data-has-active={active === null ? undefined : ''}>
      {children}
    </div>
  );
}
