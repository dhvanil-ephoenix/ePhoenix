import { contrastRatio } from './contrast';

/**
 * The admin's accent, made from the site's brand colour (site_settings.theme.primary). The accent
 * fills buttons and the current sidebar item, and colours links and focus rings, so it must read
 * as text on the page and carry text of its own at WCAG AA (4.5:1) in both light and dark mode.
 * The brand colour is darkened (light mode) or lightened (dark mode) only as far as that needs.
 */

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * The surfaces the accent must read on: the palest grey of light mode (hovered rows, the current
 * sidebar item) and the lightest grey of dark mode, so it reads on every surface lighter or darker.
 */
export const LIGHT_GROUND = '#f4f4f5';
export const DARK_GROUND = '#27272a';
/** The two text colours an accent can carry. */
export const LIGHT_INK = '#ffffff';
export const DARK_INK = '#111113';

const AA = 4.5;

export interface AccentPair {
  /** The accent itself. */
  accent: string;
  /** Text on the accent (white or near-black, whichever reads). */
  foreground: string;
}

export interface BrandPalette {
  light: AccentPair;
  dark: AccentPair;
}

function channels(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b]
    .map((c) =>
      Math.round(Math.min(255, Math.max(0, c)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

/** `hex` mixed toward `toward` by `amount` (0 to 1), in sRGB. */
export function mix(hex: string, toward: string, amount: number): string {
  const a = channels(hex);
  const b = channels(toward);
  return toHex([0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * amount) as [number, number, number]);
}

/** Whichever of the two inks reads better on `background`. */
function inkOn(background: string): string {
  return (contrastRatio(LIGHT_INK, background) ?? 0) >= (contrastRatio(DARK_INK, background) ?? 0)
    ? LIGHT_INK
    : DARK_INK;
}

/**
 * The first step of `hex` toward `toward` (5% at a time) that reads on `ground` and carries an ink
 * at AA. Falls back to `toward` itself, which always does.
 */
function settle(hex: string, toward: string, ground: string): AccentPair {
  for (let step = 0; step <= 20; step++) {
    const accent = step === 0 ? hex.toLowerCase() : mix(hex, toward, step / 20);
    const foreground = inkOn(accent);
    if (
      (contrastRatio(accent, ground) ?? 0) >= AA &&
      (contrastRatio(foreground, accent) ?? 0) >= AA
    )
      return { accent, foreground };
  }
  return { accent: toward, foreground: inkOn(toward) };
}

/** The neutral accent when the site has no usable brand colour. */
export const NEUTRAL_PALETTE: BrandPalette = {
  light: { accent: '#18181b', foreground: LIGHT_INK },
  dark: { accent: '#fafafa', foreground: DARK_INK }
};

/** The admin's accent in light and dark mode, from a #rrggbb brand colour. */
export function brandPalette(brand: string | null | undefined): BrandPalette {
  if (!brand || !HEX.test(brand.trim())) return NEUTRAL_PALETTE;
  const hex = brand.trim();
  return {
    light: settle(hex, '#000000', LIGHT_GROUND),
    dark: settle(hex, '#ffffff', DARK_GROUND)
  };
}

/** The palette as the CSS custom properties styles/admin-theme.css reads. */
export function brandStyle(palette: BrandPalette): Record<string, string> {
  return {
    '--brand': palette.light.accent,
    '--brand-foreground': palette.light.foreground,
    '--brand-dark': palette.dark.accent,
    '--brand-dark-foreground': palette.dark.foreground
  };
}
