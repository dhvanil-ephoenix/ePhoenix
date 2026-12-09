'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode
} from 'react';
import { uiText } from '@/lib/ui-text';
import {
  isKeyboardFocus,
  PauseIcon,
  PlayIcon,
  prefersReducedMotion,
  subscribeReducedMotion
} from './carousel';

/** How long a panel stays open before the next one opens by itself. */
export const PANEL_MS = 7000;
/** How long the pointer rests on a closed panel before it opens (so passing over does nothing). */
const HOVER_OPEN_MS = 140;

export interface Panel {
  key: string;
  /** Read sideways on the closed panel, and over the open one. */
  label: string;
  /** The photo's focal point, as a CSS position. */
  focal: string;
  photo: ReactNode;
  /** The headline, text and buttons, shown while the panel is open. */
  content: ReactNode;
}

/**
 * The photo-panels hero's row (components/halyard/hero-panels.tsx): one panel open at a time,
 * the others narrow photo strips with their label read sideways (stacked bars on narrow screens).
 * A strip opens on click, on keyboard focus, or when the mouse rests on it; each one is a button
 * with aria-expanded that controls its panel, and a closed panel's content is inert. The panels
 * take turns every PANEL_MS with a line filling as the time runs, holding while the pointer or
 * focus is in the row, while it is off screen or the tab is hidden; the pause button (in the open
 * panel) stops them (WCAG 2.2.2), and with reduced motion they do not move unless the visitor
 * starts them. The row is at least as tall as the tallest panel's words (--panels-fit).
 *
 * No panel is ever resized: each covers the whole row and shows through a window that the CSS
 * works out from the open panel (--panels-active) and its own place (--panel-index), so the
 * panels taking turns is never a layout shift (hero-panels.css).
 */
export function PanelsRow({ panels }: { panels: readonly Panel[] }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const elapsed = useRef(0);
  const [active, setActive] = useState(0);
  const [choice, setChoice] = useState<'play' | 'pause' | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false
  );
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [inView, setInView] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const count = panels.length;
  const canPlay = count > 1;
  const playing = canPlay && (choice ? choice === 'play' : !reducedMotion);
  const running = playing && !hovered && !focused && inView && !pageHidden;

  // A new panel starts its time from nothing (declared before the timer, so it runs first).
  useEffect(() => {
    elapsed.current = 0;
  }, [active]);

  // The time a panel has had is kept across holds, so the filling line and the timer agree.
  useEffect(() => {
    if (!running) return;
    const started = performance.now();
    const timer = window.setTimeout(
      () => setActive((at) => (at + 1) % count),
      Math.max(0, PANEL_MS - elapsed.current)
    );
    return () => {
      window.clearTimeout(timer);
      elapsed.current += performance.now() - started;
    };
  }, [running, active, count]);

  useEffect(() => {
    const el = root.current;
    if (!el || !canPlay || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.4 }
    );
    observer.observe(el);
    const visibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [canPlay]);

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  /*
    The tallest panel's words (each laid out, hidden, even while its panel is closed): the row is
    never shorter than what an open panel shows, so on a narrow screen the headline never runs
    up over the panel's label, and the row keeps one height whichever panel is open.
  */
  useEffect(() => {
    const el = root.current;
    if (!el || !panels.length || typeof ResizeObserver === 'undefined') return;
    // Looked up again whenever the panels change (the admin's live preview edits them).
    const words = [...el.querySelectorAll<HTMLElement>('.panels__content')];
    const measure = () => {
      const tallest = Math.max(0, ...words.map((word) => word.offsetHeight));
      el.style.setProperty('--panels-fit', `${Math.ceil(tallest)}px`);
    };
    const observer = new ResizeObserver(measure);
    for (const word of words) observer.observe(word);
    return () => observer.disconnect();
  }, [panels]);

  const restOn = (index: number) => {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setActive(index), HOVER_OPEN_MS);
  };
  const leave = () => window.clearTimeout(hoverTimer.current);

  return (
    <div
      ref={root}
      className='panels'
      data-running={running ? '' : undefined}
      style={{ '--panels-count': count, '--panels-active': active } as CSSProperties}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setHovered(true);
      }}
      onPointerLeave={() => {
        setHovered(false);
        leave();
      }}
      onFocus={(event) => {
        if (isKeyboardFocus(event.target)) setFocused(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <div className='panels__row'>
        {panels.map((panel, index) => {
          const open = index === active;
          const toggleId = `${id}-toggle-${index}`;
          const contentId = `${id}-panel-${index}`;
          return (
            <div
              key={panel.key}
              className='panels__panel'
              data-open={open ? '' : undefined}
              style={{ '--panel-focal': panel.focal, '--panel-index': index } as CSSProperties}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse' && !open) restOn(index);
              }}
              onPointerLeave={leave}
            >
              <div className='panels__photo' aria-hidden='true'>
                {panel.photo}
              </div>
              <span className='panels__shade' aria-hidden='true' />
              <button
                type='button'
                id={toggleId}
                className='panels__toggle'
                aria-expanded={open}
                aria-controls={contentId}
                onClick={() => setActive(index)}
                onFocus={(event) => {
                  if (isKeyboardFocus(event.currentTarget)) setActive(index);
                }}
              >
                <span className='m-text-4 panels__label'>{panel.label}</span>
                <span className='panels__plus' aria-hidden='true' />
              </button>
              {/* The label over the open panel's photo: a copy for the eye (the button names it). */}
              <span className='m-text-4 panels__eyebrow' aria-hidden='true'>
                {panel.label}
              </span>
              <div className='panels__content' id={contentId} inert={!open}>
                {panel.content}
                {/* Always there (hidden while idle), so every panel's words keep one height. */}
                <span
                  key={open && playing ? active : 'idle'}
                  className='panels__progress'
                  data-idle={open && playing ? undefined : ''}
                  style={{ '--panels-ms': `${PANEL_MS}ms` } as CSSProperties}
                  aria-hidden='true'
                />
              </div>
              {/* In the open panel, so it never sits on a closed strip's +. */}
              {open && canPlay ? (
                <button
                  type='button'
                  className='carousel__button panels__pause'
                  aria-label={playing ? uiText.heroPanels.pause : uiText.heroPanels.play}
                  onClick={() => setChoice(playing ? 'pause' : 'play')}
                >
                  {playing ? <PauseIcon /> : <PlayIcon />}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
