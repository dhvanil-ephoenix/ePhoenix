'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import {
  LIVE_ATTRIBUTE,
  fieldPieceVars,
  numberItemGroups,
  observeArrivals,
  parseTrackPoint,
  trackProgress,
  voicesPhotoSize,
  voicesTintVars,
  wheelStep,
  wheelTarget,
  wheelUnit,
  type PageBox
} from '@/lib/motion';

/**
 * Client half of Halyard's motion kit (8B, MIT). Renders nothing.
 *
 * Per page (keyed by the pathname, since the root layout persists across client navigations):
 *  - always: flowing arrows pause while off screen (Halyard's atom-script:m-arrow);
 *  - under data-8b-live (the gate in lib/motion.ts): numbers [data-8b-items] groups, starts
 *    [data-8b-motion] elements as they arrive, runs the measured scenes (field notes, voices) and
 *    the signals dial, re-measures on resize and once fonts load, realigns running scroll-driven
 *    animations, and pauses endless loops that are out of view.
 *
 * Once per document: the smooth wheel (fine pointers only), which the menu pauses through
 * `wheel.stop()` / `wheel.start()`.
 */
export function MotionKit() {
  const pathname = usePathname();
  return <PageMotion key={pathname} path={pathname} />;
}

const isLive = () => document.documentElement.hasAttribute(LIVE_ATTRIBUTE);

/*
  The kit writes attributes and custom properties onto the page's elements (--i / --n on list
  items, data-8b-off, .is-in), so it must not start before React has hydrated them: an element
  changed first no longer matches the server's HTML, and React reports a hydration mismatch it
  will not repair. The layout (where the kit lives) can hydrate well before the page does (the
  page waits for its own code), so the page itself says when it is ready: PageReady, the last
  thing in every page's <main>, runs its effect only once everything before it has hydrated.
*/
let readyPath: string | null = null;
const waiting = new Set<() => void>();

/** Calls `fn` once the page at `path` is hydrated (now, if it already is). Returns a cancel. */
export function whenPageReady(path: string, fn: () => void): () => void {
  if (readyPath === path) {
    fn();
    return () => {};
  }
  const check = () => {
    if (readyPath !== path) return;
    waiting.delete(check);
    fn();
  };
  waiting.add(check);
  return () => {
    waiting.delete(check);
  };
}

/** Marks the page at `path` hydrated (PageReady's effect); returns the unmark for its cleanup. */
export function markPageReady(path: string): () => void {
  readyPath = path;
  for (const check of [...waiting]) check();
  return () => {
    if (readyPath === path) readyPath = null;
  };
}

/**
 * The page's "hydrated" mark for the motion kit: render it as the last child of every page's
 * <main>. Renders nothing.
 */
export function PageReady() {
  const pathname = usePathname();
  useEffect(() => markPageReady(pathname), [pathname]);
  return null;
}

/** A page without PageReady still gets its motion, this long after it mounts. */
const READY_FALLBACK_MS = 6000;

function PageMotion({ path }: { path: string }) {
  useEffect(() => {
    const cleanups: Array<() => void> = [];
    let started = false;
    const start = () => {
      started = true;
      cleanups.push(idleArrows());
      if (!isLive()) return;
      installWheel();
      const kit = createKit();
      cleanups.push(kit.dispose);
      numberItemGroups(document);
      kit.measure(() => numberItemGroups(document));
      cleanups.push(
        observeArrivals(
          document,
          (callback, options) => new IntersectionObserver(callback, options)
        ),
        pauseLoops()
      );
      fieldScenes(kit);
      voicesScenes(kit);
      signalsScenes(kit);
    };
    // Once the page is hydrated (above), the kit starts when the browser is next idle.
    const idle = 'requestIdleCallback' in window;
    let handle: number | null = null;
    const schedule = () => {
      if (handle !== null) return;
      handle = idle
        ? window.requestIdleCallback(start, { timeout: 1500 })
        : window.setTimeout(start, 150);
    };
    const stopWaiting = whenPageReady(path, schedule);
    const fallback = window.setTimeout(schedule, READY_FALLBACK_MS);
    return () => {
      stopWaiting();
      window.clearTimeout(fallback);
      if (!started && handle !== null) {
        if (idle) window.cancelIdleCallback(handle);
        else window.clearTimeout(handle);
      }
      for (const cleanup of cleanups) cleanup();
    };
  }, [path]);

  return null;
}

// ── The kit: measures, remeasure, realign, track ──────────────────────────

interface Kit {
  /** Runs `fn` now and on every remeasure (resize, fonts, load). */
  measure(fn: () => void): void;
  /** Calls `fn` with the element's progress between two track points, on scroll and remeasure. */
  track(element: Element, start: string, end: string, fn: (progress: number) => void): void;
  dispose(): void;
}

/** An element's box in page coordinates, from the offset chain (layout, not transforms). */
export function pageBox(element: HTMLElement): PageBox {
  let x = 0;
  let y = 0;
  for (
    let node: HTMLElement | null = element;
    node;
    node = node.offsetParent as HTMLElement | null
  ) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x, y, w: element.offsetWidth, h: element.offsetHeight };
}

const setVars = (element: HTMLElement, vars: Record<string, string>) => {
  for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
};

function createKit(): Kit {
  const measures = new Set<() => void>();
  const disposers: Array<() => void> = [];
  let disposed = false;
  let queued = false;

  const run = (fn: () => void) => {
    try {
      fn();
    } catch (error) {
      console.error('[motion-kit] measure failed', error);
    }
  };
  // Restart running scroll-driven animations so they pick up new ranges.
  const realign = () => {
    for (const animation of document.getAnimations()) {
      if (
        animation.timeline &&
        animation.timeline !== document.timeline &&
        animation.playState === 'running'
      ) {
        animation.pause();
        animation.play();
      }
    }
  };
  const remeasure = () => {
    if (queued || disposed) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (disposed) return;
      measures.forEach(run);
      realign();
    });
  };

  requestAnimationFrame(realign);
  const resize = new ResizeObserver(remeasure);
  resize.observe(document.body);
  void document.fonts.ready.then(remeasure);
  window.addEventListener('load', remeasure);
  disposers.push(() => {
    resize.disconnect();
    window.removeEventListener('load', remeasure);
  });

  const measure = (fn: () => void) => {
    measures.add(fn);
    run(fn);
  };

  return {
    measure,
    track(element, start, end, fn) {
      const from = parseTrackPoint(start);
      const to = parseTrackPoint(end);
      let pending = false;
      const update = () => {
        pending = false;
        const box = element.getBoundingClientRect();
        fn(trackProgress({ top: box.top, height: box.height }, window.innerHeight, from, to));
      };
      const onScroll = () => {
        if (pending) return;
        pending = true;
        requestAnimationFrame(update);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      disposers.push(() => window.removeEventListener('scroll', onScroll));
      measure(update);
    },
    dispose() {
      disposed = true;
      for (const dispose of disposers) dispose();
      measures.clear();
    }
  };
}

/** Each scene runs on its own: one failing leaves its section static, never the page broken. */
function scene(id: string, fn: () => void) {
  try {
    fn();
  } catch (error) {
    console.error(`[motion-kit] scene ${id} failed; its section stays static`, error);
  }
}

// ── Scenes ────────────────────────────────────────────────────────────────

/** Field notes: the stage's top below the head, and each photo's offset to the pile. */
function fieldScenes(kit: Kit) {
  for (const section of document.querySelectorAll<HTMLElement>('.hx-field')) {
    scene('field', () => {
      const head = section.querySelector<HTMLElement>('.field__head');
      const stage = section.querySelector<HTMLElement>('.field__stage');
      const shards = [...section.querySelectorAll<HTMLElement>('.field__shard')];
      if (!head || !stage) return;
      kit.measure(() => {
        const margin = Number.parseFloat(getComputedStyle(head).marginBottom) || 0;
        section.style.setProperty(
          '--field-stage-top',
          `${head.offsetTop + head.offsetHeight + margin}px`
        );
        const stageBox = pageBox(stage);
        for (const shard of shards) setVars(shard, fieldPieceVars(stageBox, pageBox(shard)));
      });
    });
  }
}

/** Voices: how far the track travels, and when each card's tint slides into register. */
function voicesScenes(kit: Kit) {
  for (const section of document.querySelectorAll<HTMLElement>('.hx-voices:not(.hx-team)')) {
    scene('voices', () => {
      const pin = section.querySelector<HTMLElement>('.voices__pin');
      const track = section.querySelector<HTMLElement>('.voices__track');
      const cards = [...section.querySelectorAll<HTMLElement>('.voices__card')];
      if (!pin || !track) return;
      kit.measure(() => {
        const style = getComputedStyle(pin);
        // A long quote must not run below the pinned screen: the photos give way to the text.
        track.style.removeProperty('--voices-photo');
        const photoOf = (card: HTMLElement) =>
          card.querySelector<HTMLElement>('.voices__photo')?.offsetHeight ?? 0;
        const max = cards[0] ? photoOf(cards[0]) : 0;
        if (max) {
          const text = Math.max(...cards.map((card) => card.offsetHeight - photoOf(card)));
          const head = section.querySelector<HTMLElement>('.voices__head')?.offsetHeight ?? 0;
          const chrome =
            (Number.parseFloat(style.paddingTop) || 0) +
            (Number.parseFloat(style.paddingBottom) || 0) +
            (Number.parseFloat(style.rowGap) || 0) +
            head;
          const size = voicesPhotoSize({ viewport: window.innerHeight, chrome, text, max });
          if (size < max) track.style.setProperty('--voices-photo', `${size}px`);
        }
        const inner =
          pin.clientWidth -
          (Number.parseFloat(style.paddingLeft) || 0) -
          (Number.parseFloat(style.paddingRight) || 0);
        section.style.setProperty('--voices-travel', `${Math.max(0, track.scrollWidth - inner)}px`);
        const view = document.documentElement.clientWidth;
        for (const card of cards) setVars(card, voicesTintVars(pageBox(card), view));
      });
    });
  }
}

/**
 * Signals: the item crossing the middle of the screen is active (its name and its dial tick
 * light up) and the big arrow turns to its bearing; before the first and after the last item it
 * lies level. Works for any number of items (Halyard's own scene fixes six).
 */
function signalsScenes(kit: Kit) {
  for (const section of document.querySelectorAll<HTMLElement>('.hx-signals')) {
    scene('signals', () => {
      const items = [...section.querySelectorAll<HTMLElement>('.signals__item')];
      const ticks = [...section.querySelectorAll<HTMLElement>('.signals__tick')];
      const active = new Set<number>();
      const update = () => {
        const current = [...active].sort((a, b) => a - b)[0];
        const bearing =
          current === undefined
            ? 0
            : Number.parseFloat(
                items[current]?.style.getPropertyValue('--signals-bearing') ?? '0'
              ) || 0;
        section.style.setProperty('--signals-angle', `${-bearing}deg`);
      };
      items.forEach((item, index) => {
        kit.track(item, '0% 50%', '100% 50%', (progress) => {
          const on = progress > 0 && progress < 1;
          item.classList.toggle('is-active', on);
          ticks[index]?.classList.toggle('is-active', on);
          if (on) active.add(index);
          else active.delete(index);
          update();
        });
      });
    });
  }
}

// ── Arrows, loops ─────────────────────────────────────────────────────────

/** Flowing arrows pause while off screen (Halyard's atom-script:m-arrow), with or without motion. */
function idleArrows(): () => void {
  const arrows = [...document.querySelectorAll('.m-arrow')].filter((arrow) =>
    arrow.querySelector('.m-arrow__flow')
  );
  if (!arrows.length || !('IntersectionObserver' in window)) return () => {};
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) entry.target.toggleAttribute('data-idle', !entry.isIntersecting);
    },
    { rootMargin: '10% 0px' }
  );
  for (const arrow of arrows) observer.observe(arrow);
  return () => observer.disconnect();
}

/** Endless time-based animations stop while neither they nor their section show. */
function pauseLoops(): () => void {
  const seen = new Set<Element>();
  const loops = new Map<Element, Element>();
  const watch = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) seen.add(entry.target);
      else seen.delete(entry.target);
    }
    loops.forEach((section, element) =>
      element.toggleAttribute('data-8b-off', !seen.has(element) && !seen.has(section))
    );
  });
  const scan = () => {
    for (const animation of document.getAnimations()) {
      const effect = animation.effect as KeyframeEffect | null;
      const element = effect?.target;
      if (
        !element ||
        loops.has(element) ||
        effect.getTiming().iterations !== Infinity ||
        animation.timeline !== document.timeline
      ) {
        continue;
      }
      const section = element.closest('section,header,footer') ?? element;
      loops.set(element, section);
      watch.observe(element);
      watch.observe(section);
    }
  };
  scan();
  window.addEventListener('load', scan);
  document.addEventListener('animationstart', scan, true);
  return () => {
    watch.disconnect();
    window.removeEventListener('load', scan);
    document.removeEventListener('animationstart', scan, true);
  };
}

// ── Smooth wheel (once per document) ──────────────────────────────────────

let wheelPaused = false;
let wheelInstalled = false;

/** The menu stops the smooth wheel while it is open, so the page under it does not move. */
export const wheel = {
  stop() {
    wheelPaused = true;
  },
  start() {
    wheelPaused = false;
  }
};

/** True when an element between the target and the page can still scroll in this direction. */
function innerScroller(node: Element | null, dy: number): boolean {
  for (
    let current = node;
    current && current !== document.body && current !== document.documentElement;
    current = current.parentElement
  ) {
    if (
      !/(auto|scroll)/.test(getComputedStyle(current).overflowY) ||
      current.scrollHeight <= current.clientHeight
    ) {
      continue;
    }
    if (
      dy > 0
        ? current.scrollTop + current.clientHeight < current.scrollHeight - 1
        : current.scrollTop > 0
    ) {
      return true;
    }
  }
  return false;
}

function installWheel(): void {
  if (wheelInstalled || !matchMedia('(pointer: fine)').matches) return;
  wheelInstalled = true;
  let target = window.scrollY;
  let current = window.scrollY;
  let last = 0;
  let running = false;

  const step = (now: number) => {
    current = wheelStep(current, target, now - last);
    last = now;
    window.scrollTo({ top: current, behavior: 'instant' });
    if (current !== target) requestAnimationFrame(step);
    else running = false;
  };

  window.addEventListener(
    'wheel',
    (event) => {
      if (
        wheelPaused ||
        !isLive() ||
        event.ctrlKey ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        innerScroller(event.target as Element | null, event.deltaY)
      ) {
        return;
      }
      event.preventDefault();
      if (!running) target = current = window.scrollY;
      target = wheelTarget(
        target,
        event.deltaY * wheelUnit(event.deltaMode, window.innerHeight),
        document.documentElement.scrollHeight - window.innerHeight
      );
      if (!running) {
        running = true;
        last = performance.now();
        requestAnimationFrame(step);
      }
    },
    { passive: false }
  );
}
