/** WCAG 2.x contrast helpers for the theme colour editor. */

const HEX = /^#([0-9a-f]{6})$/i;

/** Relative luminance of a #rrggbb colour, or null for anything else. */
export function luminance(hex: string): number | null {
  const match = HEX.exec(hex.trim());
  if (!match?.[1]) return null;
  const value = Number.parseInt(match[1], 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two colours (1 to 21), or null if either is invalid. */
export function contrastRatio(a: string, b: string): number | null {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export type WcagLevel = 'AAA' | 'AA' | 'AA large' | 'fail';

/** The best WCAG level a ratio meets for normal text (large text from 3:1). */
export function wcagLevel(ratio: number): WcagLevel {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA large';
  return 'fail';
}

export interface ContrastPair {
  label: string;
  foreground: string;
  background: string;
  ratio: number | null;
  level: WcagLevel | null;
}

/** The pairs the public site actually renders, checked live as colours change. */
export function themeContrastPairs(theme: {
  primary: string;
  secondary: string;
  dark: string;
  tint: string;
}): ContrastPair[] {
  const white = '#ffffff';
  const pairs: Omit<ContrastPair, 'ratio' | 'level'>[] = [
    { label: 'Body text (dark on white)', foreground: theme.dark, background: white },
    { label: 'Text on tint sections', foreground: theme.dark, background: theme.tint },
    {
      label: 'Links and accents (secondary on white)',
      foreground: theme.secondary,
      background: white
    },
    { label: 'Button text (white on primary)', foreground: white, background: theme.primary },
    { label: 'Button text (white on secondary)', foreground: white, background: theme.secondary },
    { label: 'Light text on dark sections', foreground: white, background: theme.dark }
  ];
  return pairs.map((pair) => {
    const ratio = contrastRatio(pair.foreground, pair.background);
    return { ...pair, ratio, level: ratio === null ? null : wcagLevel(ratio) };
  });
}
