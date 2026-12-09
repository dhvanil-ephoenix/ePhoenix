'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MegaGroup, MegaLink, MegaMenu } from '@/lib/mega';
import { SmartLink } from '../smart-link';
import { Shard } from './art';

const pad = (n: number) => String(n + 1).padStart(2, '0');

/**
 * Hover intent: a category tab takes over only once the pointer rests on it this long, so
 * sweeping across other tabs on the way down to the services changes nothing. Focus is immediate.
 */
const INTENT_MS = 180;

/** How long a swap between menus (Services ↔ Industries) slides. */
export const MEGA_SWAP_MS = 340;

/** A panel's part in a swap: sliding in or out, toward the next menu (right) or the previous. */
export type MegaSwapState = 'in-next' | 'in-prev' | 'out-next' | 'out-prev';

/**
 * A desktop mega menu panel (Services, Industries). On the left, a tall photo of whatever is under
 * the pointer, captioned with its title and summary. On the right, for a grouped menu, the
 * categories as a 4 × 2 board of numbered tabs with their service counts (cut corners, the active
 * one pale blue), and under them the active category's services as rows with a one-line summary;
 * for a flat menu (Industries), its entries as rows.
 */
export function MegaPanel({
  id,
  label,
  menu,
  swap,
  fromHeight
}: {
  id: string;
  label: string;
  menu: MegaMenu;
  /** Set while moving between menus: this panel's content slides in or out (see header.tsx). */
  swap?: MegaSwapState;
  /** The panel being left's height, which this one eases from as it slides in. */
  fromHeight?: number | null;
}) {
  const [active, setActive] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const leaving = swap?.startsWith('out') ?? false;
  // The frame eases from the old panel's height to this one's, so swapping never jumps.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || !fromHeight || typeof panel.animate !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = panel.offsetHeight;
    if (Math.abs(to - fromHeight) < 2) return;
    panel.animate([{ height: `${fromHeight}px` }, { height: `${to}px` }], {
      duration: MEGA_SWAP_MS,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)'
    });
    // Only as the panel first appears.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The link under the pointer: the sidebar shows its photo; otherwise the active category's.
  const [hovered, setHovered] = useState<MegaLink | null>(null);
  const intent = useRef(0);
  useEffect(() => () => window.clearTimeout(intent.current), []);

  const grouped = menu.kind === 'grouped';
  const groups = menu.groups;
  const group: MegaGroup | undefined = grouped
    ? groups[Math.min(active, groups.length - 1)]
    : undefined;
  const rows = grouped ? (group?.links ?? []) : (groups[0]?.links ?? []);
  const shown = hovered ?? (grouped ? group : rows[0]) ?? null;
  const shownTitle = shown ? ('title' in shown ? shown.title : shown.label) : '';

  const choose = (index: number) => {
    window.clearTimeout(intent.current);
    setActive(index);
    setHovered(null);
  };
  const tabEvents = (index: number) => ({
    onMouseEnter: () => {
      window.clearTimeout(intent.current);
      intent.current = window.setTimeout(() => choose(index), INTENT_MS);
    },
    onMouseLeave: () => window.clearTimeout(intent.current),
    onFocus: () => choose(index)
  });
  const rowEvents = (link: MegaLink) => ({
    onMouseEnter: () => setHovered(link),
    onFocus: () => setHovered(link)
  });

  return (
    <div
      ref={panelRef}
      id={leaving ? undefined : id}
      className='hx-mega'
      role={leaving ? undefined : 'region'}
      aria-label={leaving ? undefined : label}
      aria-hidden={leaving || undefined}
      inert={leaving || undefined}
      data-swap={swap}
    >
      <div className='mega__e'>
        <div className='mega__e-side'>
          {shown?.image ? (
            <Shard
              key={shown.image.src}
              image={shown.image}
              alt=''
              cut='b'
              colour
              sizes='420px'
              className='mega__e-photo'
            />
          ) : null}
          <div className='mega__e-caption'>
            <p className='mega__e-title'>{shownTitle}</p>
            {shown?.text ? <p className='mega__e-text'>{shown.text}</p> : null}
          </div>
        </div>
        <div className='mega__e-main'>
          {grouped ? (
            <ul className='mega__e-tabs'>
              {groups.map((tab, index) => (
                <li key={tab.title}>
                  <SmartLink
                    href={tab.href}
                    className='mega__e-tab'
                    data-active={index === active ? '' : undefined}
                    {...tabEvents(index)}
                  >
                    <span className='m-text-4 mega__num'>{pad(index)}</span>
                    <span className='mega__e-tab-title'>{tab.title}</span>
                    <span className='mega__e-tab-count'>{tab.links.length}</span>
                  </SmartLink>
                </li>
              ))}
            </ul>
          ) : null}
          <ul className='mega__e-rows'>
            {rows.map((row) => (
              <li key={row.href}>
                <SmartLink
                  href={row.href}
                  className='mega__e-row'
                  data-active={hovered?.href === row.href ? '' : undefined}
                  {...rowEvents(row)}
                >
                  <span className='mega__e-label'>{row.label}</span>
                  {row.text ? <span className='mega__e-summary'>{row.text}</span> : null}
                </SmartLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
