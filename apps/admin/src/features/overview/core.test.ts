import { describe, expect, it, vi } from 'vitest';
import { averageScore, load, scoreTone } from './core';

describe('averageScore', () => {
  it('rounds the mean, and has none for no pages', () => {
    expect(averageScore([80, 91, 70])).toBe(80);
    expect(averageScore([])).toBeNull();
  });
});

describe('scoreTone', () => {
  it('reads 80 and up as good, 50 and up as fair, lower as poor', () => {
    expect(scoreTone(80)).toBe('good');
    expect(scoreTone(79)).toBe('fair');
    expect(scoreTone(50)).toBe('fair');
    expect(scoreTone(49)).toBe('poor');
    expect(scoreTone(null)).toBe('none');
  });
});

describe('load', () => {
  it('passes the data through, and turns a failure into a card that says so', async () => {
    expect(await load('leads', async () => 3)).toEqual({ ok: true, data: 3 });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      await load('leads', async () => {
        throw new Error('down');
      })
    ).toEqual({ ok: false });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
