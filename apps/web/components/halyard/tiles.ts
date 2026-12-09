/*
  The tile footer's maths (components/halyard/tile-footer.tsx). Pure, so the unit tests run it
  directly.
*/

export type Rgb = readonly [number, number, number];

/** How much of its cell's height a whole tile fills, tip to tip: the rest is the gap between. */
export const TILE_FILL = 0.92;
/** Cells the letter covers less than this stay empty. */
export const MIN_COVERAGE = 0.05;
/** Cells covered at least this much get a whole tile. */
export const FULL_COVERAGE = 0.9;

/** A CSS colour as canvas reads it back ('#rrggbb' or 'rgb(a)(r, g, b…)'), as [r, g, b]; else null. */
export function parseRgb(color: string): Rgb | null {
  const value = color.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    const channel = (at: number) => Number.parseInt(full.slice(at, at + 2), 16);
    return [channel(0), channel(2), channel(4)];
  }
  const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/i.exec(value);
  if (rgb) {
    const channel = (at: 1 | 2 | 3) => Math.round(Number(rgb[at]));
    return [channel(1), channel(2), channel(3)];
  }
  return null;
}

/** `from` moved `k` (0–1) of the way to `to`, as a canvas colour. */
export function mixRgb(from: Rgb, to: Rgb, k: number): string {
  const t = clamp01(k);
  const at = (i: 0 | 1 | 2) => Math.round(from[i] + (to[i] - from[i]) * t);
  return `rgb(${at(0)},${at(1)},${at(2)})`;
}

/**
 * A tile's own colour from the average of the logo under it: none (-1, the ink) for a grey or black
 * letter, else the colour packed as 0xrrggbb, rounded to steps of 8 so tiles of one shade share a
 * fill. "Coloured" is the logo roll's test (logo-roll.tsx): channels more than 64 apart.
 */
export function tileColour(r: number, g: number, b: number): number {
  if (Math.max(r, g, b) - Math.min(r, g, b) <= 64) return -1;
  const step = (v: number) => Math.min(255, Math.round(v / 8) * 8);
  return (step(r) << 16) | (step(g) << 8) | step(b);
}

/** A packed 0xrrggbb colour as [r, g, b]. */
export function unpackRgb(packed: number): Rgb {
  return [(packed >> 16) & 255, (packed >> 8) & 255, packed & 255];
}

/** A box of pixels: its left and top edges and its right and bottom ones (exclusive). */
export interface PixelBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The box holding the coloured pixels (inked, channels more than 64 apart) of an RGBA image
 * `width` × `height` between columns `from` and `to`, or null when there are none.
 */
export function colouredBox(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  from: number,
  to: number
): PixelBox | null {
  let box: PixelBox | null = null;
  const start = Math.max(0, Math.floor(from));
  const end = Math.min(width, Math.ceil(to));
  for (let y = 0; y < height; y += 1) {
    for (let x = start; x < end; x += 1) {
      const at = (y * width + x) * 4;
      if ((pixels[at + 3] ?? 0) <= 32) continue;
      const r = pixels[at] ?? 0;
      const g = pixels[at + 1] ?? 0;
      const b = pixels[at + 2] ?? 0;
      if (Math.max(r, g, b) - Math.min(r, g, b) <= 64) continue;
      if (!box) box = { left: x, top: y, right: x + 1, bottom: y + 1 };
      else {
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x + 1);
        box.bottom = y + 1;
      }
    }
  }
  return box;
}

/**
 * How wide the logo's mark is set `tall` high, `aspect` (width over height) as drawn, once its
 * strokes are thickened by `thicken` of that height on every side.
 */
export function markWidth(tall: number, aspect: number, thicken: number): number {
  const grow = tall * thicken;
  return Math.max(0, tall - 2 * grow) * aspect + 2 * grow;
}

/** The font size that sets a word measured `measured` px wide at 100px to `width` px wide. */
export function fitFontSize(measured: number, width: number): number {
  return measured > 0 && width > 0 ? (width / measured) * 100 : 0;
}

/**
 * The band the wordmark shows above the bottom edge, in px: its cap height less the part cut off
 * below (`crop`, 0–0.6, of the cap height).
 */
export function visibleBand(cap: number, crop: number): number {
  return Math.max(0, cap * (1 - Math.min(0.6, Math.max(0, crop))));
}

/** The size of a tile's cell for a footer this wide: smaller tiles on small screens. */
export function tileGapFor(width: number): number {
  return width < 640 ? 4 : width < 1100 ? 6 : 7;
}

/**
 * Half the height of a tile whose cell the letter covers `coverage` (0–1) of: whole inside the
 * letter, smaller and smaller toward its edges (by area, down to a speck), so its curves come out
 * smooth; 0 for a cell left empty.
 */
export function tileHalf(coverage: number, gap: number): number {
  if (coverage < MIN_COVERAGE) return 0;
  return (Math.min(1, Math.sqrt(coverage / FULL_COVERAGE)) * gap * TILE_FILL) / 2;
}

/** What a tile is traced on: a canvas context or path. */
export interface PathLike {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
}

/**
 * Traces one tile centred on (x, y): a diamond, a square stood on its point, `half` from its centre
 * to its side tips and `halfY` to its top and bottom ones (equal, but for the squash of a flip).
 */
export function traceTile(path: PathLike, x: number, y: number, half: number, halfY: number) {
  path.moveTo(x, y - halfY);
  path.lineTo(x + half, y);
  path.lineTo(x, y + halfY);
  path.lineTo(x - half, y);
  path.closePath();
}

/**
 * A fixed wait (0–`spread` ms) for the tile at `row`, `column`, the same every time, so a patch of
 * neighbours does not turn back all at once.
 */
export function tileScatter(row: number, column: number, spread: number): number {
  const hash = (((column * 7919 + row * 104_729) % 97) + 97) % 97;
  return (hash / 96) * Math.max(0, spread);
}

/**
 * A flipping tile at `progress` (0–1): how tall it shows (1 flat on, 0 edge on) and whether its
 * new face is turned to the front yet.
 */
export function flipFace(progress: number): { height: number; turned: boolean } {
  const p = clamp01(progress);
  return { height: Math.abs(Math.cos(Math.PI * p)), turned: p >= 0.5 };
}

/** How long a tile `distance` px from the pointer waits to flip: the nearest first. */
export function flipDelay(distance: number, reach: number, stagger: number): number {
  return reach > 0 ? clamp01(distance / reach) * stagger : 0;
}

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}
