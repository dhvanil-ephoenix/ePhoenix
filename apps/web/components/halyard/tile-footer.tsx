'use client';

import { getImageProps } from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { MediaImage } from '@/lib/media';
import { colouredSlices, inkColumnsOf, logoSlices } from './logo-roll';
import {
  colouredBox,
  fitFontSize,
  flipDelay,
  flipFace,
  markWidth,
  mixRgb,
  parseRgb,
  tileColour,
  tileGapFor,
  tileHalf,
  tileScatter,
  traceTile,
  unpackRgb,
  visibleBand,
  type Rgb
} from './tiles';

/** How much of the word's cap height hangs below the bottom edge. */
const CROP = 0.2;
/** How near the pointer a tile flips, in px. */
const REACH = 80;
/** How much longer the farthest tile in reach waits to flip than the nearest, in ms. */
const STAGGER = 160;
/** How long one flip takes, in ms. */
const FLIP_MS = 420;
/** How long a flipped tile stays turned once the pointer has gone, in ms. */
const HOLD_MS = 900;
/** The wordmark's letter spacing, in em. */
const TRACKING = -0.04;
/** How many points across and down each cell is sampled to see how much the letter covers it. */
const SAMPLES = 5;
/*
  The logo's mark (the X) is set as the logo sets it: as tall as the small letters (e, o, n) and a
  little more, standing on the baseline and dipping just under it as the round letters do, as far
  from its neighbour as the letters are from each other.
*/
/** The mark's height, of the face's x-height. */
const MARK_HEIGHT = 1.04;
/** How far the mark dips under the baseline, of the x-height. */
const MARK_DROP = 0.02;
/**
 * How much the mark is thickened on every side, of its height: toward the face's heavy weight,
 * short of closing the gaps that make its design.
 */
const THICKEN = 0.02;
/** The space between the letters and the mark, in em, when the face's own cannot be measured. */
const MARK_GAP = 0.06;

/** The logo's coloured mark: where it is in the image, and which end of the word it stands for. */
interface Mark {
  image: HTMLImageElement;
  at: 'start' | 'end';
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

const NAVY: Rgb = [11, 28, 46];
const LIGHT: Rgb = [240, 240, 240];
const BLUE: Rgb = [10, 125, 209];

// Each tile's slots in the tile array.
const X = 0;
const Y = 1;
const HALF = 2;
/** How long (ms) it waits to flip back, so a patch does not turn all at once. */
const SCATTER = 3;
/** The face it shows at rest: 0 its own (the ink, or its colour in the logo), 1 flipped. */
const FACE = 4;
/** When its flip starts (ms), or -1 when it is not flipping. */
const FLIP_AT = 5;
/** The face its flip turns to. */
const FLIP_TO = 6;
/** Until when (ms) a flipped tile stays turned. */
const HOLD = 7;
/** Its colour in the logo (0xrrggbb), or -1 for the ink. */
const COLOUR = 8;
const STRIDE = 9;

/**
 * The footer's shell: a navy closing sheet, its corners cut on the diagonal like the page's section
 * sheets, with the brand set enormous along the bottom, cropped by the bottom edge, and built from
 * small diamonds. Each is sized by how much of its cell the letter covers, so the word keeps its
 * curves at any width. The word is the site name in the stylesheet's face and the light ink; when
 * the `logo` has a coloured mark at one end (the X), the letter it stands for is drawn as that mark
 * instead, sized and spaced as the logo has it, its strokes thickened toward the face's weight, in
 * its own colours tile by tile.
 *
 * The word is there at once, whole. Under the pointer the tiles flip over one by one, nearest
 * first, like a flip board (the ink to the theme blue, the mark's colours to the ink), and flip
 * back a moment after it moves on. The tiles are one 2D canvas behind the columns (`children`,
 * rendered on the server); colours, face and weight come from the stylesheet
 * (styles/halyard/footer.css). The canvas sleeps when nothing moves and while the footer is off
 * screen; with reduced motion the tiles hold still.
 */
export function TileFooter({
  word,
  logo = null,
  children
}: {
  word: string;
  logo?: MediaImage | null;
  children: ReactNode;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  // Through the site's own image route, so the canvas may read its pixels.
  const logoSrc = logo
    ? getImageProps({
        src: logo.src,
        width: logo.width,
        height: logo.height,
        alt: '',
        sizes: '1600px'
      }).props.src
    : null;

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const band = bandRef.current;
    const ctx = canvas?.getContext('2d');
    if (!root || !canvas || !band || !ctx) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = motion.matches;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let laidOut = '';
    let px = -1e5;
    let py = -1e5;
    let raf = 0;
    let layoutFrame = 0;
    let visible = true;
    let tiles = new Float64Array(0);
    let count = 0;
    let bg = NAVY;
    let ink = LIGHT;
    let warm = BLUE;
    let bandTop = 0;
    let alive = true;
    let mark: Mark | null = null;

    /** A colour from the stylesheet, as canvas understands it (`fallback` when it cannot). */
    const colorOf = (name: string, fallback: Rgb): Rgb => {
      ctx.fillStyle = mixRgb(fallback, fallback, 0);
      const value = getComputedStyle(root).getPropertyValue(name).trim();
      if (value) ctx.fillStyle = value;
      return parseRgb(String(ctx.fillStyle)) ?? fallback;
    };

    const layout = () => {
      const width = Math.max(1, Math.round(root.clientWidth));
      const style = getComputedStyle(band);
      const face = (size: number) => `${style.fontWeight || '800'} ${size}px ${style.fontFamily}`;

      // Fit the word to the width, then give it room: the band under the columns. With the logo's
      // mark, the letter at its end is the mark instead, so the letters and the mark are fitted
      // together by their ink.
      const sign = mark && word.length > 1 ? mark : null;
      const letters = sign ? (sign.at === 'end' ? word.slice(0, -1) : word.slice(1)) : word;
      const aspect = sign ? sign.sw / sign.sh : 0;
      // At the face set on ctx: the mark's height, and the space the face leaves between letters
      // (an n's advance less its ink).
      const markTallAt = (size: number) =>
        (ctx.measureText('x').actualBoundingBoxAscent || size * 0.53) * MARK_HEIGHT;
      const spaceAt = (size: number) => {
        const n = ctx.measureText('n');
        const space = n.width - (n.actualBoundingBoxLeft + n.actualBoundingBoxRight);
        return space > 0 ? space : size * MARK_GAP;
      };
      ctx.font = face(100);
      ctx.letterSpacing = `${TRACKING * 100}px`;
      const sample = ctx.measureText(letters);
      const span = sign
        ? sample.actualBoundingBoxLeft +
          sample.actualBoundingBoxRight +
          spaceAt(100) +
          markWidth(markTallAt(100), aspect, THICKEN)
        : sample.width;
      const size = fitFontSize(span, width * 0.98);
      ctx.font = face(size);
      ctx.letterSpacing = `${TRACKING * size}px`;
      const metrics = ctx.measureText(letters);
      const cap = metrics.actualBoundingBoxAscent || size * 0.72;
      const markTall = markTallAt(size);
      const markSpace = spaceAt(size);
      /** Sets the word on the mask with its foot at `baseline`. */
      const paint = (m: CanvasRenderingContext2D, baseline: number) => {
        m.font = face(size);
        m.letterSpacing = `${TRACKING * size}px`;
        m.textBaseline = 'alphabetic';
        m.fillStyle = '#000';
        if (!sign) {
          m.fillText(letters, (width - metrics.width) / 2, baseline);
          return;
        }
        const inked = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
        const across = markWidth(markTall, aspect, THICKEN);
        const start = (width - (inked + markSpace + across)) / 2;
        const textAt = sign.at === 'end' ? start : start + across + markSpace;
        const markAt = sign.at === 'end' ? start + inked + markSpace : start;
        m.fillText(letters, textAt + metrics.actualBoundingBoxLeft, baseline);
        // The mark, on the baseline (dipping just under it): drawn once in place and again around
        // a small circle, so its strokes thicken.
        const grow = markTall * THICKEN;
        const tall = markTall - 2 * grow;
        const wide = tall * aspect;
        const x = markAt + grow;
        const y = baseline + (markTall / MARK_HEIGHT) * MARK_DROP - markTall + grow;
        const { image, sx, sy, sw, sh } = sign;
        m.drawImage(image, sx, sy, sw, sh, x, y, wide, tall);
        const turns = grow > 0 ? 16 : 0;
        for (let k = 0; k < turns; k += 1) {
          const turn = (k / turns) * Math.PI * 2;
          const dx = Math.cos(turn) * grow;
          const dy = Math.sin(turn) * grow;
          m.drawImage(image, sx, sy, sw, sh, x + dx, y + dy, wide, tall);
        }
      };
      const shown = Math.ceil(visibleBand(cap, CROP));
      const room = shown + Math.round(Math.min(56, Math.max(24, width * 0.03)));
      if (Math.abs(band.offsetHeight - room) > 1) band.style.height = `${room}px`;

      const height = Math.max(1, Math.round(root.clientHeight));
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const key = `${width}x${height}@${ratio}`;
      if (key === laidOut) return;
      laidOut = key;
      w = width;
      h = height;
      dpr = ratio;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      bg = colorOf('--footer-bg', NAVY);
      ink = colorOf('--footer-ink', LIGHT);
      warm = colorOf('--footer-warm', BLUE);

      // Set the word once on a mask the height of its band, then read a tile (its size and colour)
      // off every cell.
      const gap = tileGapFor(w);
      const top = Math.max(0, Math.floor((h - shown - gap) / gap) * gap);
      bandTop = top;
      const left = (w % gap) / 2;
      const maskHeight = Math.max(1, h - top);
      const mask = document.createElement('canvas');
      mask.width = w;
      mask.height = maskHeight;
      const m = mask.getContext('2d', { willReadFrequently: true });
      if (!m) return;
      paint(m, h + cap * CROP - top);
      let pixels: Uint8ClampedArray;
      try {
        pixels = m.getImageData(0, 0, w, maskHeight).data;
      } catch {
        // A logo the canvas may not read: the plain site name instead.
        mark = null;
        laidOut = '';
        layout();
        return;
      }
      const found: number[] = [];
      for (let gy = 0; gy * gap < maskHeight; gy += 1) {
        for (let gx = 0; left + gx * gap < w; gx += 1) {
          let sum = 0;
          let red = 0;
          let green = 0;
          let blue = 0;
          for (let sy = 0; sy < SAMPLES; sy += 1) {
            for (let sx = 0; sx < SAMPLES; sx += 1) {
              const x = Math.min(w - 1, Math.floor(left + gx * gap + ((sx + 0.5) * gap) / SAMPLES));
              const y = Math.min(
                maskHeight - 1,
                Math.floor(gy * gap + ((sy + 0.5) * gap) / SAMPLES)
              );
              const at = (y * w + x) * 4;
              const a = pixels[at + 3] ?? 0;
              sum += a;
              red += (pixels[at] ?? 0) * a;
              green += (pixels[at + 1] ?? 0) * a;
              blue += (pixels[at + 2] ?? 0) * a;
            }
          }
          const half = tileHalf(sum / (SAMPLES * SAMPLES * 255), gap);
          if (!half) continue;
          const colour = tileColour(red / sum, green / sum, blue / sum);
          found.push(
            left + gx * gap + gap / 2,
            top + gy * gap + gap / 2,
            half,
            tileScatter(gy, gx, STAGGER),
            0,
            -1,
            0,
            0,
            colour
          );
        }
      }
      tiles = new Float64Array(found);
      count = found.length / STRIDE;
      draw(performance.now());
    };

    /** What a tile shows on `face`: the ink turns to the accent, the logo's colours to the ink. */
    const faceColour = (j: number, face: number): Rgb => {
      const colour = tiles[j + COLOUR]!;
      if (colour < 0) return face === 1 ? warm : ink;
      return face === 1 ? ink : unpackRgb(colour);
    };

    /** Paints one frame; true while anything still moves. */
    const draw = (now: number): boolean => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = mixRgb(bg, bg, 0);
      ctx.fillRect(0, 0, w, h);
      const reach = reduced ? 0 : REACH;
      let moving = false;
      const inkPath = new Path2D();
      const warmPath = new Path2D();
      // The logo's colours at rest, one path per shade.
      const own = new Map<number, Path2D>();
      const turning: number[] = [];
      for (let i = 0; i < count; i += 1) {
        const j = i * STRIDE;
        const x = tiles[j + X]!;
        const y = tiles[j + Y]!;
        const half = tiles[j + HALF]!;

        if (reach) {
          const distance = Math.hypot(x - px, y - py);
          const flipping = tiles[j + FLIP_AT]! >= 0;
          const facing = flipping ? tiles[j + FLIP_TO]! : tiles[j + FACE]!;
          if (distance < reach) {
            tiles[j + HOLD] = now + HOLD_MS;
            if (facing === 0 && !flipping) {
              tiles[j + FLIP_AT] = now + flipDelay(distance, reach, STAGGER);
              tiles[j + FLIP_TO] = 1;
            }
          } else if (facing === 1 && !flipping && now > tiles[j + HOLD]!) {
            // Back to the ink, scattered a little so the patch does not turn all at once.
            tiles[j + FLIP_AT] = now + tiles[j + SCATTER]!;
            tiles[j + FLIP_TO] = 0;
          }
        }

        const flipAt = tiles[j + FLIP_AT]!;
        if (flipAt >= 0) {
          moving = true;
          const progress = (now - flipAt) / FLIP_MS;
          if (progress >= 1) {
            tiles[j + FACE] = tiles[j + FLIP_TO]!;
            tiles[j + FLIP_AT] = -1;
          } else if (progress > 0) {
            turning.push(j);
            continue;
          }
        }
        const flipped = tiles[j + FACE] === 1;
        if (flipped) moving = true;
        const colour = tiles[j + COLOUR]!;
        let path = flipped
          ? colour < 0
            ? warmPath
            : inkPath
          : colour < 0
            ? inkPath
            : own.get(colour);
        if (!path) {
          path = new Path2D();
          own.set(colour, path);
        }
        traceTile(path, x, y, half, half);
      }
      for (const [colour, path] of own) {
        ctx.fillStyle = `#${colour.toString(16).padStart(6, '0')}`;
        ctx.fill(path);
      }
      ctx.fillStyle = mixRgb(ink, ink, 0);
      ctx.fill(inkPath);
      ctx.fillStyle = mixRgb(warm, warm, 0);
      ctx.fill(warmPath);
      // Tiles mid-flip, each squashed toward its edge and shaded as it turns away from the light.
      for (const j of turning) {
        const { height, turned } = flipFace((now - tiles[j + FLIP_AT]!) / FLIP_MS);
        const shown = turned ? tiles[j + FLIP_TO]! : tiles[j + FACE]!;
        const half = tiles[j + HALF]!;
        ctx.fillStyle = mixRgb(faceColour(j, shown), bg, (1 - height) * 0.45);
        ctx.beginPath();
        traceTile(ctx, tiles[j + X]!, tiles[j + Y]!, half, Math.max(0.5, half * height));
        ctx.fill();
      }
      // A pointer near the word keeps it awake; over the columns it does not.
      return moving || (px > -1e4 && py > bandTop - REACH);
    };

    const loop = (now: number) => {
      raf = 0;
      if (!visible) return;
      if (draw(now)) raf = requestAnimationFrame(loop);
    };
    const wake = () => {
      if (!raf && visible && !reduced) raf = requestAnimationFrame(loop);
    };
    const schedule = () => {
      cancelAnimationFrame(layoutFrame);
      layoutFrame = requestAnimationFrame(layout);
    };

    const onMove = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      px = event.clientX - box.left;
      py = event.clientY - box.top;
      wake();
    };
    const onLeave = () => {
      px = -1e5;
      py = -1e5;
      wake();
    };
    const onMotion = () => {
      reduced = motion.matches;
      laidOut = '';
      layout();
    };

    layout();
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('pointercancel', onLeave);
    motion.addEventListener('change', onMotion);
    // Laid out again on the next frame, so a change of size never loops inside the observer.
    const resize = new ResizeObserver(schedule);
    resize.observe(root);
    const view = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? true;
        if (!visible) return;
        setSeen(true);
        wake();
      },
      { threshold: 0.15 }
    );
    view.observe(root);
    /**
     * The logo's coloured mark, read as the header's letter roll reads it (logo-roll.tsx): its
     * glyph columns, the coloured one at either end, and the box of its coloured pixels. Null when
     * there is none, or the image cannot be read.
     */
    const findMark = (image: HTMLImageElement): Mark | null => {
      const width = Math.min(image.naturalWidth, 1200);
      const height = Math.max(1, Math.round((image.naturalHeight / image.naturalWidth) * width));
      const probe = document.createElement('canvas');
      probe.width = width;
      probe.height = height;
      const p = probe.getContext('2d', { willReadFrequently: true });
      if (!p || !width) return null;
      p.drawImage(image, 0, 0, width, height);
      let data: Uint8ClampedArray;
      try {
        data = p.getImageData(0, 0, width, height).data;
      } catch {
        return null;
      }
      const columns = inkColumnsOf(data, width, height);
      const slices = logoSlices(columns.ink);
      const keep = colouredSlices(slices, columns.ink, columns.colour);
      if (slices.length < 2) return null;
      const at = keep.at(-1) ? 'end' : keep[0] ? 'start' : null;
      if (!at) return null;
      const [from, to] = slices[at === 'end' ? slices.length - 1 : 0]!;
      const box = colouredBox(data, width, height, (from / 100) * width, (to / 100) * width);
      if (!box) return null;
      const scale = image.naturalWidth / width;
      return {
        image,
        at,
        sx: box.left * scale,
        sy: box.top * scale,
        sw: (box.right - box.left) * scale,
        sh: (box.bottom - box.top) * scale
      };
    };

    // The logo, once loaded, lends the word its mark.
    if (logoSrc) {
      const logoImage = new window.Image();
      logoImage.decoding = 'async';
      logoImage.onload = () => {
        if (!alive) return;
        mark = findMark(logoImage);
        if (!mark) return;
        laidOut = '';
        schedule();
      };
      logoImage.src = logoSrc;
    }
    // A web font that lands late sets the word again in its real face.
    void document.fonts?.ready.then(() => {
      if (!alive) return;
      laidOut = '';
      schedule();
    });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(layoutFrame);
      resize.disconnect();
      view.disconnect();
      motion.removeEventListener('change', onMotion);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('pointercancel', onLeave);
    };
  }, [word, logoSrc]);

  return (
    <footer
      ref={rootRef}
      className='hx-footer'
      data-8b-section='footer'
      data-seen={seen ? '' : undefined}
    >
      <canvas ref={canvasRef} className='footer__canvas' aria-hidden='true' />
      {children}
      <div ref={bandRef} className='footer__word'>
        <p className='u-sr'>{word}</p>
      </div>
    </footer>
  );
}
