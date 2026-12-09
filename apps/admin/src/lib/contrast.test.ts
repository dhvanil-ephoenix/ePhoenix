import { describe, expect, it } from 'vitest';
import { contrastRatio, luminance, themeContrastPairs, wcagLevel } from './contrast';

describe('contrast', () => {
  it('computes the WCAG extremes', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });

  it('matches a known ratio', () => {
    // #767676 on white is the classic 4.54:1.
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });

  it('rejects anything that is not #rrggbb', () => {
    expect(luminance('blue')).toBeNull();
    expect(luminance('#fff')).toBeNull();
    expect(contrastRatio('#000000', 'red')).toBeNull();
  });

  it.each([
    [7.1, 'AAA'],
    [4.5, 'AA'],
    [3.2, 'AA large'],
    [2.9, 'fail']
  ] as const)('rates %s as %s', (ratio, level) => {
    expect(wcagLevel(ratio)).toBe(level);
  });

  it('checks every rendered pair', () => {
    const pairs = themeContrastPairs({
      primary: '#0d99ff',
      secondary: '#085c99',
      dark: '#1e1d28',
      tint: '#f3faff'
    });
    expect(pairs).toHaveLength(6);
    expect(pairs.find((p) => p.label.startsWith('Body text'))?.level).toBe('AAA');
    // A light primary is below AA as a background for white text: the editor sees it.
    expect(pairs.find((p) => p.label === 'Button text (white on primary)')?.ratio).toBeLessThan(
      4.5
    );
  });
});
