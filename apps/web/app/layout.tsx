// Global stylesheets first: tokens.css declares the cascade-layer order
// (tokens, base, atoms, layout, sections, scenes). Any CSS module loaded before it would
// declare its layer first and silently invert that order.
/* oxlint-disable import/no-unassigned-import */
import '@/styles/tokens.css';
import '@/styles/base.css';
// Halyard's sections and scroll scenes, one stylesheet each (global: they key on .hx-* classes).
import '@/styles/halyard/nav.css';
import '@/styles/halyard/thesis.css';
import '@/styles/halyard/hero-panels.css';
import '@/styles/halyard/showcase.css';
import '@/styles/halyard/signals.css';
import '@/styles/halyard/shifts.css';
import '@/styles/halyard/field.css';
import '@/styles/halyard/sessions.css';
import '@/styles/halyard/voices.css';
import '@/styles/halyard/report.css';
import '@/styles/halyard/faq.css';
import '@/styles/halyard/contact.css';
import '@/styles/halyard/footer.css';
import '@/styles/halyard/derived.css';
import '@/styles/halyard/pages.css';
import '@/styles/halyard/mega.css';
import '@/styles/halyard/custom.css';
import '@/styles/halyard/choices.css';
import '@/styles/halyard/parts.css';
import '@/styles/halyard/variants.css';
import '@/styles/halyard/panels.css';
import '@/styles/halyard/statement.css';
import '@/styles/halyard/engagement.css';
import '@/styles/halyard/tech-stack.css';
import '@/styles/halyard/offices.css';
import '@/styles/halyard/design.css';
/* oxlint-enable import/no-unassigned-import */
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import type { CSSProperties, ReactNode } from 'react';
import { Analytics } from '@/components/analytics';
import { JsonLd } from '@/components/json-ld';
import { MotionKit } from '@/components/motion-kit';
import { PreviewBar } from '@/components/preview-bar';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { fontVariables } from '@/lib/fonts';
import { MOTION_GATE_SCRIPT } from '@/lib/motion';
import { getSeoSettings, siteJsonLd } from '@/lib/seo';
import { SITE_LANGUAGE, isProductionSite } from '@/lib/site-config';
import { googleSiteVerification, parseAnalytics, toSiteData } from '@/lib/site-data';
import { getSettings } from '@/lib/site-settings';
import { buildThemeVars } from '@/lib/theme';
import { uiText } from '@/lib/ui-text';

/** Site-wide defaults; every page overrides title, canonical and social cards via pageMetadata(). */
export async function generateMetadata(): Promise<Metadata> {
  const [seo, settings] = await Promise.all([getSeoSettings(), getSettings()]);
  const verification = googleSiteVerification(settings.seo);
  return {
    metadataBase: new URL(`${seo.siteUrl}/`),
    title: { default: seo.siteName, template: `%s` },
    description: seo.defaultDescription || undefined,
    applicationName: seo.siteName,
    robots: seo.indexable ? undefined : { index: false, follow: true },
    ...(verification ? { verification: { google: verification } } : {})
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const settings = await getSettings();
  const site = toSiteData(settings);
  const theme = buildThemeVars(settings.theme);
  if (!theme.ok) {
    // The page still renders with the fallback tokens from styles/tokens.css.
    console.error(`[theme] ${theme.error}; using the fallback tokens`);
  }

  return (
    // suppressHydrationWarning: the motion gate adds data-8b-live to <html> before hydration.
    <html
      lang={SITE_LANGUAGE}
      className={fontVariables}
      style={theme.ok ? (theme.vars as CSSProperties) : undefined}
      suppressHydrationWarning
    >
      <body>
        <Script id='motion-gate' strategy='beforeInteractive'>
          {MOTION_GATE_SCRIPT}
        </Script>
        <a className='skip' href='#main'>
          {uiText.skipToContent}
        </a>
        <JsonLd data={await siteJsonLd(site)} />
        <SiteHeader />
        {children}
        <SiteFooter />
        <PreviewBar />
        <MotionKit />
        <Analytics
          analytics={parseAnalytics((settings as { analytics?: unknown }).analytics)}
          enabled={isProductionSite()}
        />
      </body>
    </html>
  );
}
