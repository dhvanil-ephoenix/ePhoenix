/**
 * Halyard's motion kit (8B, MIT; notice in styles/tokens.css), the pure parts. The browser wiring
 * is in components/motion-kit.tsx (and components/halyard/split-lines.tsx for line-split text).
 *
 * Motion gate from the template: marks <html> with data-8b-live only when the browser supports
 * scroll-driven animations and the visitor has not asked for reduced motion. It runs in <head>
 * before first paint; every motion rule in the stylesheets is scoped to [data-8b-live].
 */
export const MOTION_GATE_SCRIPT =
  "if(matchMedia('(prefers-reduced-motion: no-preference)').matches&&CSS.supports('animation-timeline: view()'))document.documentElement.setAttribute('data-8b-live','')";

export const LIVE_ATTRIBUTE = 'data-8b-live';

/** Default arrival point: an element is "in" once its top passes 88% of the viewport height. */
export const DEFAULT_ENTER = 0.88;

/** Sets --i (index) and --n (count) on the items of every [data-8b-items] group. */
export function numberItemGroups(root: ParentNode): void {
  for (const group of root.querySelectorAll<HTMLElement>('[data-8b-items]')) {
    const selector = group.getAttribute('data-8b-items');
    if (!selector) continue;
    let items: HTMLElement[];
    try {
      items = [...group.querySelectorAll<HTMLElement>(selector)];
    } catch {
      // An invalid selector in content must not break the page; the group simply stays unnumbered.
      continue;
    }
    items.forEach((item, index) => {
      item.style.setProperty('--i', String(index));
      item.style.setProperty('--n', String(items.length));
    });
  }
}

/** The arrival point of an element: data-8b-enter="NN" (0–100, % of viewport height) or 88%. */
export function enterRatio(element: Element): number {
  const own = Number.parseFloat(element.getAttribute('data-8b-enter') ?? '');
  return Number.isFinite(own) && own >= 0 && own <= 100 ? own / 100 : DEFAULT_ENTER;
}

export type ObserverFactory = (
  callback: IntersectionObserverCallback,
  options: IntersectionObserverInit
) => IntersectionObserver;

/**
 * Adds `.is-in` to every [data-8b-motion] element once it reaches its arrival point, or if it is
 * already above it (for example after a jump to an anchor). One observer per distinct arrival
 * point; each element is unobserved once it is in. Returns a cleanup function.
 */
export function observeArrivals(root: ParentNode, createObserver: ObserverFactory): () => void {
  const byRatio = new Map<number, Element[]>();
  for (const element of root.querySelectorAll('[data-8b-motion]:not(.is-in)')) {
    const ratio = enterRatio(element);
    const list = byRatio.get(ratio) ?? [];
    list.push(element);
    byRatio.set(ratio, list);
  }

  const observers: IntersectionObserver[] = [];
  for (const [ratio, elements] of byRatio) {
    const observer = createObserver(
      (entries, self) => {
        for (const entry of entries) {
          const limit = entry.rootBounds?.bottom ?? 0;
          if (entry.isIntersecting || entry.boundingClientRect.top < limit) {
            entry.target.classList.add('is-in');
            self.unobserve(entry.target);
          }
        }
      },
      { rootMargin: `0px 0px -${Math.round((1 - ratio) * 1000) / 10}% 0px`, threshold: 0 }
    );
    for (const element of elements) observer.observe(element);
    observers.push(observer);
  }

  return () => {
    for (const observer of observers) observer.disconnect();
  };
}

// ── Navigation bar ────────────────────────────────────────────────────────

export interface NavScrollState {
  /** Last seen scroll position. */
  y: number;
  /** Distance travelled in the current direction (positive down, negative up). */
  run: number;
  scrolled: boolean;
  hidden: boolean;
}

export const NAV_SCROLL_START: NavScrollState = { y: 0, run: 0, scrolled: false, hidden: false };

/**
 * Halyard's bar: filled once the page moves (8px); always shown above 90px; hidden after 30px of
 * travel down, shown again after 30px up. While the menu is open nothing changes.
 */
export function navScroll(state: NavScrollState, y: number, menuOpen: boolean): NavScrollState {
  const delta = y - state.y;
  const scrolled = y > 8;
  if (menuOpen || delta === 0) return { ...state, y, scrolled };
  const run = (delta > 0 === state.run > 0 ? state.run : 0) + delta;
  let hidden = state.hidden;
  if (y < 90) hidden = false;
  else if (run > 30) hidden = true;
  else if (run < -30) hidden = false;
  return { y, run, scrolled, hidden };
}

// ── Smooth wheel ──────────────────────────────────────────────────────────

/** Pixels per wheel delta unit: pixels, lines (40px) or pages (one viewport). */
export function wheelUnit(deltaMode: number, viewportHeight: number): number {
  return deltaMode === 1 ? 40 : deltaMode === 2 ? viewportHeight : 1;
}

/** The next wheel target: 95% of the wheel distance, kept inside the scrollable range. */
export function wheelTarget(target: number, deltaPixels: number, maxScroll: number): number {
  return Math.max(0, Math.min(maxScroll, target + deltaPixels * 0.95));
}

/**
 * One frame of the kit's wheel easing: the position closes on the target exponentially (rate
 * 5.3/s, frame time capped at 50ms) and snaps when within half a pixel.
 */
export function wheelStep(current: number, target: number, elapsedMs: number): number {
  const next =
    current + (target - current) * (1 - Math.exp(-5.3 * Math.min(0.05, elapsedMs / 1000)));
  return Math.abs(target - next) < 0.5 ? target : next;
}

// ── Scroll tracking ───────────────────────────────────────────────────────

/** A tracking point: a position on the element and a position on the viewport, both 0–1. */
export type TrackPoint = readonly [element: number, viewport: number];

const NAMED: Readonly<Record<string, number>> = { top: 0, center: 0.5, bottom: 1 };

/** Parses "0% 50%" or "top center" into [element, viewport] fractions. */
export function parseTrackPoint(text: string): TrackPoint {
  const [a = '0', b = '0'] = text.trim().split(/\s+/);
  const value = (word: string) => NAMED[word] ?? Number.parseFloat(word) / 100;
  return [value(a), value(b)];
}

/**
 * The kit's track progress: 0 until the element's start point reaches the viewport's start
 * point, 1 once its end point passes the viewport's end point, linear in between.
 */
export function trackProgress(
  box: { top: number; height: number },
  viewportHeight: number,
  start: TrackPoint,
  end: TrackPoint
): number {
  const d0 = box.top + box.height * start[0] - viewportHeight * start[1];
  const d1 = box.top + box.height * end[0] - viewportHeight * end[1];
  if (d1 === d0) return d0 <= 0 ? 1 : 0;
  return Math.min(1, Math.max(0, -d0 / (d1 - d0)));
}

// ── Measured scenes ───────────────────────────────────────────────────────

export interface PageBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Field notes: each photo starts piled toward the stage centre (92% of the way there). */
export function fieldPieceVars(stage: PageBox, shard: PageBox) {
  return {
    '--field-piece-x': `${(stage.x + stage.w / 2 - (shard.x + shard.w / 2)) * 0.92}px`,
    '--field-piece-y': `${(stage.y + stage.h / 2 - (shard.y + shard.h / 2)) * 0.92}px`
  };
}

/** Voices: when a card's red tint starts and ends sliding, and how much it still holds. */
export function voicesTintVars(card: PageBox, viewportWidth: number) {
  const start = card.x - viewportWidth;
  const end = card.x + card.w - viewportWidth * 0.97;
  const passed = Math.min(1, Math.max(0, -start / (end - start)));
  return {
    '--voices-tint-start': `${start}px`,
    '--voices-tint-end': `${end}px`,
    '--voices-tint-hold': `${30 * (1 - passed) ** 3}%`
  };
}

/**
 * Voices: the photo height that lets every card fit the pinned screen. The stage is one screen
 * tall while the track runs sideways, so the photo gives way to the longest quote: the window
 * height less the stage's own chrome (padding, head, gap) and the tallest card's text, between
 * `min` and the stylesheet's height (`max`).
 */
export function voicesPhotoSize({
  viewport,
  chrome,
  text,
  max,
  min = 140
}: {
  viewport: number;
  chrome: number;
  text: number;
  max: number;
  min?: number;
}): number {
  return Math.round(Math.min(max, Math.max(min, viewport - chrome - text - 8)));
}

/**
 * Signals: the dial bearings by position. Halyard's six, then two more in the same spirit for
 * longer lists; past the end they repeat.
 */
export const SIGNAL_BEARINGS = [38, 24, 12, -30, 56, -46, 30, -18] as const;

export const signalBearing = (index: number): number =>
  SIGNAL_BEARINGS[index % SIGNAL_BEARINGS.length] ?? 0;

// ── Line split ────────────────────────────────────────────────────────────

/**
 * Groups word indexes into lines by their measured top: a new line starts when a word sits more
 * than 2px below the previous line's top (the kit's split).
 */
export function groupLines(tops: readonly number[]): number[][] {
  const lines: number[][] = [];
  let lineTop: number | null = null;
  tops.forEach((top, index) => {
    if (lineTop === null || Math.abs(top - lineTop) > 2) {
      lines.push([]);
      lineTop = top;
    }
    lines.at(-1)?.push(index);
  });
  return lines;
}
