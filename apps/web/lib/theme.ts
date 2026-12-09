import { siteThemeSchema } from '@ephoenix/db';

/** The brand colours that site_settings.theme controls, as CSS custom properties. */
export const THEME_COLOR_KEYS = ['primary', 'secondary', 'dark', 'tint'] as const;

type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number];

export type ThemeVars = Readonly<Record<`--color-${ThemeColorKey}`, string>>;

export type ThemeResult = { ok: true; vars: ThemeVars } | { ok: false; error: string };

// Same rule as siteThemeSchema, checked again at the point of output so nothing but #rrggbb can
// ever reach a style attribute, even if the schema changes.
const HEX_COLOR = /^#[0-9a-f]{6}$/;

/**
 * Validates a raw site_settings.theme value and turns its colours into CSS custom properties
 * (`--color-primary`, `--color-secondary`, `--color-dark`, `--color-tint`).
 *
 * Only validated, lower-cased #rrggbb values are emitted. `theme.font` is not emitted: the font is
 * self-hosted by next/font at build time, so a font name from the database cannot load anything.
 */
export function buildThemeVars(raw: unknown): ThemeResult {
  const parsed = siteThemeSchema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'theme'}: ${issue.message}`)
      .join('; ');
    return { ok: false, error: `Invalid site theme (${problems})` };
  }

  const vars = {} as Record<`--color-${ThemeColorKey}`, string>;
  for (const key of THEME_COLOR_KEYS) {
    const value = parsed.data[key].toLowerCase();
    if (!HEX_COLOR.test(value)) {
      return { ok: false, error: `Invalid site theme (${key}: not a #rrggbb hex colour)` };
    }
    vars[`--color-${key}`] = value;
  }
  return { ok: true, vars };
}
