'use client';

import Image, { getImageProps } from 'next/image';
import { useEffect, useState, type CSSProperties } from 'react';
import type { MediaImage } from '@/lib/media';

/** A glyph's horizontal span in the logo, as percentages of its width. */
export type LogoSlice = readonly [start: number, end: number];

/**
 * The logo's glyph columns from its alpha channel: runs of columns holding ink, split at the
 * middle of each transparent gap. Runs narrower than `minRun` (a fraction of the width: an i's
 * dot, a stray pixel) join their neighbour. At most `max` slices; one slice when no gap is found.
 */
export function logoSlices(
  columnHasInk: readonly boolean[],
  { minRun = 0.02, max = 14 } = {}
): LogoSlice[] {
  const width = columnHasInk.length;
  if (!width) return [[0, 100]];
  const runs: [number, number][] = [];
  for (let x = 0; x < width; x++) {
    if (!columnHasInk[x]) continue;
    const last = runs.at(-1);
    if (last && last[1] === x) last[1] = x + 1;
    else runs.push([x, x + 1]);
  }
  // Fold slivers into the run before them (or after, for the first).
  const merged: [number, number][] = [];
  for (const run of runs) {
    const prev = merged.at(-1);
    if (prev && (run[1] - run[0] < width * minRun || prev[1] - prev[0] < width * minRun)) {
      prev[1] = run[1];
    } else merged.push([...run]);
  }
  while (merged.length > max) {
    // Join the pair with the narrowest gap.
    let best = 1;
    for (let i = 2; i < merged.length; i++) {
      if (merged[i]![0] - merged[i - 1]![1] < merged[best]![0] - merged[best - 1]![1]) best = i;
    }
    merged[best - 1]![1] = merged[best]![1];
    merged.splice(best, 1);
  }
  if (merged.length < 2) return [[0, 100]];
  const pct = (x: number) => Math.round((x / width) * 10000) / 100;
  return merged.map((run, i) => {
    const before = merged[i - 1];
    const after = merged[i + 1];
    const start = before ? (before[1] + run[0]) / 2 : 0;
    const end = after ? (run[1] + after[0]) / 2 : width;
    return [pct(start), pct(end)] as const;
  });
}

/**
 * Which slices are mostly coloured glyphs (an X in the brand gradient) rather than the neutral
 * wordmark: more than half of their inked columns hold a saturated pixel.
 */
export function colouredSlices(
  slices: readonly LogoSlice[],
  ink: readonly boolean[],
  colour: readonly boolean[]
): boolean[] {
  const width = ink.length;
  return slices.map(([start, end]) => {
    let inked = 0;
    let coloured = 0;
    for (let x = Math.floor((start / 100) * width); x < Math.ceil((end / 100) * width); x++) {
      if (!ink[x]) continue;
      inked++;
      if (colour[x]) coloured++;
    }
    return inked > 0 && coloured / inked > 0.5;
  });
}

/**
 * Columns of an image that hold ink (alpha above `threshold` in any row), and those that hold a
 * saturated (coloured, not grey) pixel.
 */
function inkColumns(
  image: HTMLImageElement,
  threshold = 32
): { ink: boolean[]; colour: boolean[] } {
  const width = Math.min(image.naturalWidth, 640);
  const height = Math.max(1, Math.round((image.naturalHeight / image.naturalWidth) * width));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return { ink: [], colour: [] };
  context.drawImage(image, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  return inkColumnsOf(data, width, height, threshold);
}

/** inkColumns over an image's RGBA pixels, `width` × `height` (the footer reads its mark so). */
export function inkColumnsOf(
  data: ArrayLike<number>,
  width: number,
  height: number,
  threshold = 32
): { ink: boolean[]; colour: boolean[] } {
  const ink = Array.from({ length: width }, () => false);
  const colour = Array.from({ length: width }, () => false);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if ((data[i + 3] ?? 0) <= threshold) continue;
      ink[x] = true;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 64) colour[x] = true;
    }
  }
  return { ink, colour };
}

/**
 * The site logo with a letter roll on hover: the logo is cut into its glyph columns, read from
 * the image's transparent gaps once it loads; on hover of the enclosing `.hx-logo-trigger` each
 * glyph slides up and out while the same glyph slides up from below in the deep blue (a coloured
 * glyph, the X, keeps its own colours so it stays distinct), one after another from the last
 * glyph back to the first; leaving plays it back. Until the columns are read (or if they cannot
 * be), the plain image shows.
 */
export function LogoRoll({
  logo,
  className,
  priority = false
}: {
  logo: MediaImage;
  className?: string;
  priority?: boolean;
}) {
  const { props } = getImageProps({
    src: logo.src,
    width: logo.width,
    height: logo.height,
    alt: '',
    sizes: '240px'
  });
  const src = props.src;
  const [slices, setSlices] = useState<{ spans: LogoSlice[]; keep: boolean[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const image = new window.Image();
    image.decoding = 'async';
    image.onload = () => {
      if (cancelled) return;
      try {
        const { ink, colour } = inkColumns(image);
        const spans = logoSlices(ink);
        setSlices({ spans, keep: colouredSlices(spans, ink, colour) });
      } catch {
        // A cross-origin image taints the canvas: roll the logo as one piece.
        setSlices({ spans: [[0, 100]], keep: [false] });
      }
    };
    image.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <span
      className={['hx-logo', className].filter(Boolean).join(' ')}
      data-ready={slices ? '' : undefined}
      style={
        {
          '--logo': `url("${src.replace(/"/g, '%22')}")`,
          '--logo-ratio': `${logo.width} / ${logo.height}`
        } as CSSProperties
      }
    >
      <Image
        className='hx-logo__base'
        src={logo.src}
        width={logo.width}
        height={logo.height}
        alt=''
        sizes='240px'
        preload={priority}
        fetchPriority={priority ? 'high' : 'auto'}
      />
      {slices ? (
        <span className='hx-logo__roll' aria-hidden='true'>
          {slices.spans.map(([start, end], index) => (
            <span
              key={index}
              className={
                slices.keep[index] ? 'hx-logo__slice hx-logo__slice--keep' : 'hx-logo__slice'
              }
              style={
                {
                  '--from': `${start}%`,
                  '--to': `${100 - end}%`,
                  '--delay': `${(slices.spans.length - 1 - index) * 30}ms`
                } as CSSProperties
              }
            >
              <span className='hx-logo__face' />
              <span
                className={
                  slices.keep[index]
                    ? 'hx-logo__face hx-logo__face--hover hx-logo__face--keep'
                    : 'hx-logo__face hx-logo__face--hover'
                }
              />
            </span>
          ))}
        </span>
      ) : null}
    </span>
  );
}
