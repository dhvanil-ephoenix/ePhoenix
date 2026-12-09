import { describe, expect, it } from 'vitest';
import { brandPalette, brandStyle, DARK_GROUND, LIGHT_GROUND, mix, NEUTRAL_PALETTE } from './brand';
import { contrastRatio } from './contrast';

const reads = (a: string, b: string) => (contrastRatio(a, b) ?? 0) >= 4.5;

describe('brandPalette', () => {
  it.each(['#0a7dd1', '#ffcc00', '#22c55e', '#7c3aed', '#000000', '#ffffff', '#e11d48'])(
    'gives %s an accent that reads, with text that reads on it, in both modes',
    (brand) => {
      const { light, dark } = brandPalette(brand);
      expect(reads(light.accent, LIGHT_GROUND)).toBe(true);
      expect(reads(light.foreground, light.accent)).toBe(true);
      expect(reads(dark.accent, DARK_GROUND)).toBe(true);
      expect(reads(dark.foreground, dark.accent)).toBe(true);
    }
  );

  it('keeps a brand colour that already reads, and moves one that does not only a little', () => {
    // #0a7dd1 is under 4.5:1 on the pale grey: a few 5% steps darker pass, close to the brand.
    const { light } = brandPalette('#0a7dd1');
    const steps = [1, 2, 3, 4].map((k) => mix('#0a7dd1', '#000000', k / 20));
    expect(steps).toContain(light.accent);
    expect(brandPalette('#1d4ed8').light.accent).toBe('#1d4ed8');
  });

  it('falls back to the neutral accent without a usable colour', () => {
    expect(brandPalette(null)).toEqual(NEUTRAL_PALETTE);
    expect(brandPalette('blue')).toEqual(NEUTRAL_PALETTE);
    expect(brandPalette('#abc')).toEqual(NEUTRAL_PALETTE);
  });

  it('writes the custom properties the theme reads', () => {
    expect(Object.keys(brandStyle(brandPalette('#0a7dd1')))).toEqual([
      '--brand',
      '--brand-foreground',
      '--brand-dark',
      '--brand-dark-foreground'
    ]);
  });
});
