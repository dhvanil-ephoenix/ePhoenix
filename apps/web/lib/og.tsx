import { siteThemeSchema } from '@ephoenix/db';

/** What the generated social image shows. */
export interface OgCard {
  siteName: string;
  /** Small label above the title (category, client), or null. */
  label?: string | null;
  title: string;
  colors: { primary: string; dark: string; tint: string };
}

/** Brand colours from site_settings.theme; neutral greys when the stored theme is invalid. */
export function ogColors(theme: unknown): OgCard['colors'] {
  const parsed = siteThemeSchema.safeParse(theme);
  if (parsed.success) {
    return { primary: parsed.data.primary, dark: parsed.data.dark, tint: parsed.data.tint };
  }
  return FALLBACK_COLORS;
}

/** Brand-free fallback: brand colours live only in site settings and styles/tokens.css. */
const FALLBACK_COLORS: OgCard['colors'] = { primary: '#8a8a8a', dark: '#1a1a1a', tint: '#f5f5f5' };

/** Title for the card: the page title, trimmed to fit three lines at the card's size. */
export function ogTitle(title: string, max = 90): string {
  const clean = title.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/**
 * The 1200×630 card in Halyard's language: the cool grey ground, ink type, the site name and the
 * label as small UPPERCASE lines between hairline rules, the title large and light, and a torn
 * vermilion paper strip. Rendered by next/og (Satori), so only flexbox and inline styles.
 */
export function OgCardView({ siteName, label, title, colors }: OgCard) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px 80px',
        background: colors.tint,
        color: colors.dark
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 22,
          letterSpacing: '0.08em',
          textTransform: 'uppercase'
        }}
      >
        <div>{siteName}</div>
        {label ? <div style={{ color: colors.primary }}>{label}</div> : null}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
        <div style={{ height: 1, width: '100%', background: `${colors.dark}52` }} />
        <div
          style={{
            fontSize: 72,
            fontWeight: 300,
            lineHeight: 1.02,
            letterSpacing: '-0.03em',
            maxWidth: 1000
          }}
        >
          {title}
        </div>
        <div
          style={{
            width: 260,
            height: 22,
            background: colors.primary,
            clipPath: 'polygon(0 24%, 5% 0, 96% 12%, 100% 64%, 95% 100%, 3% 84%)'
          }}
        />
      </div>
    </div>
  );
}
