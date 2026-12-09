import { describe, expect, it } from 'vitest';
import {
  colouredBox,
  fitFontSize,
  flipDelay,
  flipFace,
  markWidth,
  mixRgb,
  parseRgb,
  tileGapFor,
  tileHalf,
  tileColour,
  tileScatter,
  traceTile,
  unpackRgb,
  TILE_FILL,
  visibleBand,
  type PathLike
} from './tiles';

describe('tile maths', () => {
  it('reads the colours canvas gives back', () => {
    expect(parseRgb('#0b1c2e')).toEqual([11, 28, 46]);
    expect(parseRgb('#fff')).toEqual([255, 255, 255]);
    expect(parseRgb('rgba(10, 125, 209, 0.5)')).toEqual([10, 125, 209]);
    expect(parseRgb('rgb(1 2 3)')).toEqual([1, 2, 3]);
    expect(parseRgb('blue')).toBeNull();
  });

  it('mixes toward the accent, clamped', () => {
    expect(mixRgb([0, 0, 0], [200, 100, 50], 0.5)).toBe('rgb(100,50,25)');
    expect(mixRgb([0, 0, 0], [200, 100, 50], 2)).toBe('rgb(200,100,50)');
    expect(mixRgb([0, 0, 0], [200, 100, 50], -1)).toBe('rgb(0,0,0)');
  });

  it('keeps a coloured part of the logo in its own colour and inks the grey letters', () => {
    expect(tileColour(51, 51, 51)).toBe(-1);
    expect(tileColour(240, 240, 240)).toBe(-1);
    expect(tileColour(0, 0, 0)).toBe(-1);
    const blue = tileColour(10, 155, 245);
    expect(blue).toBeGreaterThanOrEqual(0);
    expect(unpackRgb(blue)).toEqual([8, 152, 248]);
    expect(unpackRgb(tileColour(5, 102, 176))).toEqual([8, 104, 176]);
    expect(unpackRgb(tileColour(255, 0, 0))).toEqual([255, 0, 0]);
  });

  it('finds the box of the logo’s coloured mark, ignoring grey letters and faint pixels', () => {
    // 6 × 3: a grey letter in columns 0–1, a blue mark in columns 3–4 (rows 1–2), one faint blue.
    const pixels: number[] = [];
    for (let y = 0; y < 3; y += 1) {
      for (let x = 0; x < 6; x += 1) {
        if (x < 2) pixels.push(51, 51, 51, 255);
        else if ((x === 3 || x === 4) && y > 0) pixels.push(10, 155, 245, 255);
        else if (x === 5 && y === 0) pixels.push(10, 155, 245, 20);
        else pixels.push(0, 0, 0, 0);
      }
    }
    expect(colouredBox(pixels, 6, 3, 0, 6)).toEqual({ left: 3, top: 1, right: 5, bottom: 3 });
    expect(colouredBox(pixels, 6, 3, 0, 3)).toBeNull();
    expect(colouredBox(pixels, 6, 3, 4, 6)).toEqual({ left: 4, top: 1, right: 5, bottom: 3 });
  });

  it('sizes the mark to its height, its thickened strokes included', () => {
    expect(markWidth(100, 1, 0)).toBe(100);
    expect(markWidth(100, 1.5, 0)).toBe(150);
    expect(markWidth(100, 1.5, 0.02)).toBeCloseTo(96 * 1.5 + 4);
    expect(markWidth(10, 1, 0.9)).toBeCloseTo(18);
  });

  it('fits the word to the width and crops its band', () => {
    expect(fitFontSize(400, 1200)).toBe(300);
    expect(fitFontSize(0, 1200)).toBe(0);
    expect(visibleBand(200, 0.2)).toBe(160);
    expect(visibleBand(200, 2)).toBe(80);
    expect(visibleBand(200, -1)).toBe(200);
  });

  it('uses smaller tiles on small screens', () => {
    expect(tileGapFor(375)).toBe(4);
    expect(tileGapFor(900)).toBe(6);
    expect(tileGapFor(1440)).toBe(7);
  });

  it('fills a covered cell and shrinks the tiles toward the letter’s edge, down to a speck', () => {
    const whole = (10 * TILE_FILL) / 2;
    expect(tileHalf(1, 10)).toBeCloseTo(whole);
    expect(tileHalf(0.9, 10)).toBeCloseTo(whole);
    expect(tileHalf(0.225, 10)).toBeCloseTo(whole * 0.5);
    expect(tileHalf(0.06, 10)).toBeGreaterThan(0);
    expect(tileHalf(0.06, 10)).toBeLessThan(whole * 0.3);
    expect(tileHalf(0.03, 10)).toBe(0);
  });

  it('traces a tile as a diamond with four equal sides', () => {
    const tips: [number, number][] = [];
    let closed = false;
    const path: PathLike = {
      moveTo: (x, y) => tips.push([x, y]),
      lineTo: (x, y) => tips.push([x, y]),
      closePath: () => {
        closed = true;
      }
    };
    traceTile(path, 10, 10, 5, 5);
    expect(closed).toBe(true);
    expect(tips).toEqual([
      [10, 5],
      [15, 10],
      [10, 15],
      [5, 10]
    ]);
    const side = (i: number) => {
      const [ax, ay] = tips[i]!;
      const [bx, by] = tips[(i + 1) % 4]!;
      return Math.hypot(bx - ax, by - ay);
    };
    for (const i of [1, 2, 3]) expect(side(i)).toBeCloseTo(side(0));
  });

  it('gives each tile its own fixed wait, within the spread', () => {
    expect(tileScatter(0, 0, 160)).toBe(0);
    for (const [row, column] of [
      [5, 3],
      [2, 1],
      [-1, 7]
    ] as const) {
      expect(tileScatter(row, column, 160)).toBeGreaterThanOrEqual(0);
      expect(tileScatter(row, column, 160)).toBeLessThanOrEqual(160);
      expect(tileScatter(row, column, 160)).toBe(tileScatter(row, column, 160));
    }
    expect(tileScatter(2, 1, 160)).not.toBe(tileScatter(2, 2, 160));
    expect(tileScatter(5, 3, -10)).toBe(0);
  });

  it('turns a flipping tile edge on halfway, then shows its new face', () => {
    expect(flipFace(0)).toEqual({ height: 1, turned: false });
    expect(flipFace(0.25).turned).toBe(false);
    expect(flipFace(0.5).height).toBeCloseTo(0);
    expect(flipFace(0.5).turned).toBe(true);
    expect(flipFace(1).height).toBeCloseTo(1);
    expect(flipFace(2)).toEqual(flipFace(1));
  });

  it('flips the tiles nearest the pointer first', () => {
    expect(flipDelay(0, 64, 160)).toBe(0);
    expect(flipDelay(32, 64, 160)).toBe(80);
    expect(flipDelay(200, 64, 160)).toBe(160);
    expect(flipDelay(10, 0, 160)).toBe(0);
  });
});
