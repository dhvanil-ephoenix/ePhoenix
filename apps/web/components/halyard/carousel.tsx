'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode
} from 'react';
import { uiText } from '@/lib/ui-text';

/** How long each slide stays before the carousel moves on by itself. */
export const AUTOPLAY_MS = 6000;

/**
 * A row of slides that scrolls sideways with snap points, in the theme's language: the round arrow
 * buttons, a "1 of 8" count and a thin progress rule under the track. It needs no library: the
 * track is a native scroller (swipe, trackpad, and the arrow keys once it has focus), and the
 * buttons scroll it by one slide. How many slides show at once is the caller's CSS
 * (--carousel-per-view on the root, 1 by default). Without JavaScript the track still scrolls.
 *
 * It moves on by itself every `interval` ms, back to the start after the last slide, as the APG
 * auto-rotating carousel does: it holds while the pointer is over it or focus is inside it, while
 * it is off screen or the tab is hidden, and never starts for visitors who ask for reduced motion.
 * The pause button (first in the controls) stops it for good, as WCAG 2.2.2 asks of anything that
 * moves by itself; a click on previous or next restarts the wait.
 */
export function Carousel({
  label,
  slides,
  className,
  slideClassName,
  autoplay = true,
  interval = AUTOPLAY_MS
}: {
  /** What the carousel holds, for screen readers ("Case studies"). */
  label: string;
  slides: readonly ReactNode[];
  className?: string;
  slideClassName?: string;
  /** Move on by itself (default true). */
  autoplay?: boolean;
  /** How long each slide stays, in ms. */
  interval?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [atEnd, setAtEnd] = useState(slides.length <= 1);
  const count = slides.length;
  // The visitor's choice on the pause button (null: not made, so reduced motion decides), and
  // what holds it for now.
  const [choice, setChoice] = useState<'play' | 'pause' | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false
  );
  const playing = choice ? choice === 'play' : !reducedMotion;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [inView, setInView] = useState(false);
  const canPlay = autoplay && count > 1;
  const rotating = canPlay && playing && !hovered && !focused && inView;

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const items = [...el.children] as HTMLElement[];
    // Not laid out (in a hidden tab, or before layout): keep the last reading.
    if (!items[0]?.offsetWidth) return;
    const left = el.scrollLeft;
    // The first slide whose left edge is at or past the scroll position (half a slide's grace).
    let current = 0;
    items.forEach((item, i) => {
      if (item.offsetLeft - items[0]!.offsetLeft <= left + item.offsetWidth / 2) current = i;
    });
    setIndex(current);
    setAtEnd(left + el.clientWidth >= el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    return () => {
      el.removeEventListener('scroll', measure);
      resize.disconnect();
    };
  }, [measure]);

  /** Scrolls to a slide by its position (clamped to the first and last). */
  const scrollToSlide = useCallback((to: number) => {
    const el = track.current;
    const items = el ? ([...el.children] as HTMLElement[]) : [];
    const target = items[Math.min(Math.max(to, 0), items.length - 1)];
    if (!el || !target) return;
    const reduce = prefersReducedMotion();
    el.scrollTo({
      left: target.offsetLeft - (items[0]?.offsetLeft ?? 0),
      behavior: reduce ? 'auto' : 'smooth'
    });
  }, []);

  const go = (step: 1 | -1) => scrollToSlide(index + step);

  // Only while at least half of it is on screen (a browser without IntersectionObserver: never).
  useEffect(() => {
    const el = root.current;
    if (!el || !canPlay || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [canPlay]);

  // Held while a mouse is over it or keyboard focus is inside it (a mouse click on a button does
  // not hold it).
  useEffect(() => {
    const el = root.current;
    if (!el || !canPlay) return;
    const enter = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') setHovered(true);
    };
    const leave = () => setHovered(false);
    const focusIn = (event: FocusEvent) => {
      if (event.target instanceof Element && isKeyboardFocus(event.target)) setFocused(true);
    };
    const focusOut = (event: FocusEvent) => {
      if (!el.contains(event.relatedTarget as Node | null)) setFocused(false);
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('focusin', focusIn);
    el.addEventListener('focusout', focusOut);
    return () => {
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('focusin', focusIn);
      el.removeEventListener('focusout', focusOut);
    };
  }, [canPlay]);

  // The next slide after `interval`; after the last, back to the first. Any move (by itself, a
  // button or a swipe) changes the index and so restarts the wait.
  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => {
      if (document.hidden) return;
      scrollToSlide(atEnd ? 0 : index + 1);
    }, interval);
    return () => window.clearTimeout(timer);
  }, [rotating, index, atEnd, interval, scrollToSlide]);

  return (
    // A div, not a <section>: the carousel sits inside a section and is not one of the page's own.
    <div
      ref={root}
      className={className ? `hx-carousel ${className}` : 'hx-carousel'}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role='region'
      aria-roledescription='carousel'
      aria-label={label}
    >
      <div
        ref={track}
        className='carousel__track'
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scroller must be focusable for keyboard scrolling
        tabIndex={0}
        // Announce slide changes only when the visitor makes them, not on every turn by itself.
        aria-live={rotating ? 'off' : 'polite'}
      >
        {slides.map((slide, i) => (
          // The APG carousel's slide: a group with the "slide" role description.
          <div
            // oxlint-disable-next-line react/no-array-index-key -- slides are positional
            key={i}
            className={slideClassName ? `carousel__slide ${slideClassName}` : 'carousel__slide'}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
            role='group'
            aria-roledescription='slide'
            aria-label={uiText.carousel.slide(i + 1, count)}
          >
            {slide}
          </div>
        ))}
      </div>
      {count > 1 ? (
        <div className='carousel__controls'>
          {canPlay ? (
            <button
              type='button'
              className='carousel__button carousel__play'
              aria-label={playing ? uiText.carousel.pause : uiText.carousel.play}
              onClick={() => setChoice(playing ? 'pause' : 'play')}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
            </button>
          ) : null}
          <span className='m-text-4 carousel__count' aria-hidden='true'>
            {uiText.carousel.count(index + 1, count)}
          </span>
          <span className='carousel__progress' aria-hidden='true'>
            <span style={{ width: `${((index + 1) / count) * 100}%` }} />
          </span>
          <button
            type='button'
            className='carousel__button'
            aria-label={uiText.carousel.previous}
            disabled={index === 0}
            onClick={() => go(-1)}
          >
            <ArrowIcon flip />
          </button>
          <button
            type='button'
            className='carousel__button'
            aria-label={uiText.carousel.next}
            disabled={atEnd}
            onClick={() => go(1)}
          >
            <ArrowIcon />
          </button>
        </div>
      ) : null}
    </div>
  );
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
export const prefersReducedMotion = () => window.matchMedia?.(REDUCED_MOTION).matches ?? false;
export function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia?.(REDUCED_MOTION);
  query?.addEventListener?.('change', onChange);
  return () => query?.removeEventListener?.('change', onChange);
}

/** Focus that came from the keyboard (where the browser can tell). */
export function isKeyboardFocus(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
}

export function PauseIcon() {
  return (
    <svg viewBox='0 0 16 16' aria-hidden='true'>
      <path d='M5.5 3v10M10.5 3v10' />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg viewBox='0 0 16 16' aria-hidden='true'>
      <path d='M5 3l8 5-8 5z' />
    </svg>
  );
}

function ArrowIcon({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox='0 0 16 16'
      aria-hidden='true'
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
    >
      <path d='M1 8h12M9 3.5 13.5 8 9 12.5' />
    </svg>
  );
}
