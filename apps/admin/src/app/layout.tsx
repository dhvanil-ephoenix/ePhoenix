import Providers from '@/components/layout/providers';
import { Toaster } from '@/components/ui/sonner';
import { fontVariables } from '@/components/themes/font.config';
import ThemeProvider from '@/components/themes/theme-provider';
import { brandPalette, brandStyle } from '@/lib/brand';
import { adminTitle, getBrandColour, getSiteName } from '@/lib/site-settings';
import type { Metadata, Viewport } from 'next';
import type { CSSProperties } from 'react';
import NextTopLoader from 'nextjs-toploader';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import '../styles/globals.css';

/** The phone's status bar, matching the theme's page colour (styles/admin-theme.css). */
const META_THEME_COLORS = {
  light: '#fdfdfd',
  dark: '#0f0f11'
};

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName();
  const title = adminTitle(siteName);
  return {
    title: { default: title, template: `%s | ${title}` },
    description: siteName ? `Content management for ${siteName}.` : 'Content management.',
    robots: {
      index: false,
      follow: false
    }
  };
}

export const viewport: Viewport = {
  themeColor: META_THEME_COLORS.light
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The accent is the site's brand colour, made to read in light and dark (lib/brand.ts).
  const accent = brandStyle(brandPalette(await getBrandColour()));

  return (
    <html
      lang='en'
      suppressHydrationWarning
      className={fontVariables}
      style={accent as CSSProperties}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                // Set meta theme color
                if (localStorage.theme === 'dark' || ((!('theme' in localStorage) || localStorage.theme === 'system') && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '${META_THEME_COLORS.dark}')
                }
              } catch (_) {}
            `
          }}
        />
      </head>
      <body className='bg-background overflow-x-hidden overscroll-none font-sans antialiased'>
        <NextTopLoader color='var(--primary)' showSpinner={false} />
        <NuqsAdapter>
          <ThemeProvider
            attribute='class'
            defaultTheme='system'
            enableSystem
            disableTransitionOnChange
            enableColorScheme
          >
            <Providers>
              <Toaster />
              {children}
            </Providers>
          </ThemeProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
