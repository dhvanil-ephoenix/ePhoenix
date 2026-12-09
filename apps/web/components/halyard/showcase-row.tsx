'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { uiText } from '@/lib/ui-text';
import {
  isKeyboardFocus,
  PauseIcon,
  PlayIcon,
  prefersReducedMotion,
  subscribeReducedMotion
} from './carousel';

/** From this width the cards sit in a row with one open; below it they scroll sideways, all open. */
export const SHOWCASE_WIDE = '(min-width: 900px)';
/** How long the pointer rests on a closed card before it opens (so passing over does nothing). */
const HOVER_OPEN_MS = 140;

const wideQuery = () =>
  typeof window === 'undefined' || typeof window.matchMedia !== 'function'
    ? null
    : window.matchMedia(SHOWCASE_WIDE);
const isWide = () => wideQuery()?.matches ?? true;
const subscribeWide = (onChange: () => void) => {
  const query = wideQuery();
  query?.addEventListener?.('change', onChange);
  return () => query?.removeEventListener?.('change', onChange);
};

export interface ShowcaseCard {
  key: string;
  /** The case study's title: names the card's button. */
  title: string;
  /** What a closed card shows over its dimmed cover: the client's logo, or a name. */
  peek: ReactNode;
  /** The cover photo (always there, under the clip). */
  cover: ReactNode;
  /** A short muted clip played on the open card, when there is one. */
  clip: { src: string; type: string } | null;
  /** The title, logo, summary and buttons, shown while the card is open. */
  content: ReactNode;
}

/**
 * The case-study showcase's row (components/halyard/case-showcase.tsx): one card open at a
 * time, wide, the others narrow with a dimmed cover and the client's logo. A card opens on click,
 * on keyboard focus, or when the mouse rests on it; each one is a button with aria-expanded that
 * controls its card, and a closed card's content is inert. The open card's clip plays muted on a
 * loop only on wide screens, while the row is on screen and the tab is visible, and never with
 * reduced motion unless the visitor starts it; its button stops it (WCAG 2.2.2). On narrow
 * screens every card is open and the row scrolls sideways; no clip plays.
 */
export function ShowcaseRow({ cards }: { cards: readonly ShowcaseCard[] }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const [active, setActive] = useState(0);
  const [choice, setChoice] = useState<'play' | 'pause' | null>(null);
  const [inView, setInView] = useState(false);
  /** The row has been on screen: until then no clip is loaded (and none is in the server HTML). */
  const [seen, setSeen] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const wide = useSyncExternalStore(subscribeWide, isWide, () => true);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false
  );
  const clip = wide ? (cards[active]?.clip ?? null) : null;
  const hasClips = wide && cards.some((card) => card.clip);
  const playing = hasClips && (choice ? choice === 'play' : !reducedMotion);
  const running = playing && inView && !pageHidden;

  useEffect(() => {
    const el = root.current;
    if (!el || !hasClips || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting);
        setInView(visible);
        if (visible) setSeen(true);
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    const visibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [hasClips]);

  // The clip follows the row: playing while it may, held (not unloaded) while it may not.
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.muted = true;
    if (running) void el.play()?.catch(() => undefined);
    else el.pause();
  }, [running, active, clip]);

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  const restOn = (index: number) => {
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setActive(index), HOVER_OPEN_MS);
  };
  const leave = () => window.clearTimeout(hoverTimer.current);

  return (
    <div ref={root} className='showcase' data-wide={wide ? '' : undefined}>
      <ul className='showcase__row'>
        {cards.map((card, index) => {
          const open = !wide || index === active;
          const contentId = `${id}-card-${index}`;
          return (
            <li
              key={card.key}
              className='showcase__card'
              data-open={open ? '' : undefined}
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse' && !open) restOn(index);
              }}
              onPointerLeave={leave}
            >
              <div className='showcase__media' aria-hidden='true'>
                {card.cover}
                {index === active && clip && playing && seen ? (
                  <video
                    key={clip.src}
                    ref={video}
                    className='showcase__clip'
                    muted
                    loop
                    playsInline
                    preload='auto'
                    disablePictureInPicture
                  >
                    <source src={clip.src} type={clip.type} />
                  </video>
                ) : null}
              </div>
              <span className='showcase__shade' aria-hidden='true' />
              <button
                type='button'
                className='showcase__toggle'
                aria-expanded={open}
                aria-controls={contentId}
                aria-label={card.title}
                onClick={() => setActive(index)}
                onFocus={(event) => {
                  if (isKeyboardFocus(event.currentTarget)) setActive(index);
                }}
              >
                <span className='showcase__peek' aria-hidden='true'>
                  {card.peek}
                </span>
                <span className='showcase__plus' aria-hidden='true' />
              </button>
              <div className='showcase__content' id={contentId} inert={!open}>
                {card.content}
              </div>
            </li>
          );
        })}
      </ul>
      {clip ? (
        <button
          type='button'
          className='carousel__button showcase__pause'
          aria-label={playing ? uiText.caseShowcase.pause : uiText.caseShowcase.play}
          onClick={() => setChoice(playing ? 'pause' : 'play')}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
      ) : null}
    </div>
  );
}
