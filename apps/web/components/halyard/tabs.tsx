'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface TabItem {
  /** The tab's button label. */
  tab: ReactNode;
  /** What the tab shows. */
  panel: ReactNode;
}

/**
 * Tabs on the ARIA tabs pattern: one tab in the tab order (roving tabindex), the arrow keys move
 * between tabs and show each (both arrow pairs work in either orientation), Home and End jump to
 * the ends. Every panel is rendered, the others hidden, so their text is in the page; without
 * JavaScript a noscript rule shows them all, one under another.
 */
export function Tabs({
  label,
  items,
  orientation = 'horizontal',
  className
}: {
  /** What the tabs choose between, for screen readers (the section heading). */
  label: string;
  items: readonly TabItem[];
  orientation?: 'horizontal' | 'vertical';
  className?: string;
}) {
  const base = useId();
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const tabId = (i: number) => `${base}-tab-${i}`;
  const panelId = (i: number) => `${base}-panel-${i}`;

  const select = (i: number) => {
    const next = (i + items.length) % items.length;
    setSelected(next);
    tabs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        select(selected + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        select(selected - 1);
        break;
      case 'Home':
        select(0);
        break;
      case 'End':
        select(items.length - 1);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <div className={className ? `hx-tabs ${className}` : 'hx-tabs'} data-orientation={orientation}>
      <noscript>
        <style>
          {'.hx-tabs .tabs__list{display:none}.hx-tabs .tabs__panel[hidden]{display:block}'}
        </style>
      </noscript>
      <div className='tabs__list' role='tablist' aria-label={label} aria-orientation={orientation}>
        {items.map((item, i) => (
          <button
            // oxlint-disable-next-line react/no-array-index-key -- tabs are positional
            key={i}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            id={tabId(i)}
            type='button'
            role='tab'
            className='tabs__tab'
            aria-selected={i === selected}
            aria-controls={panelId(i)}
            tabIndex={i === selected ? 0 : -1}
            onClick={() => setSelected(i)}
            onKeyDown={onKeyDown}
          >
            {item.tab}
          </button>
        ))}
      </div>
      <div className='tabs__panels'>
        {items.map((item, i) => (
          <div
            // oxlint-disable-next-line react/no-array-index-key -- panels follow their tabs
            key={i}
            id={panelId(i)}
            role='tabpanel'
            className='tabs__panel'
            aria-labelledby={tabId(i)}
            hidden={i !== selected}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- ARIA tabs: the panel takes focus
            tabIndex={0}
          >
            {item.panel}
          </div>
        ))}
      </div>
    </div>
  );
}
