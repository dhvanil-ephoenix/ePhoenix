import { Geist, Geist_Mono } from 'next/font/google';

import { cn } from '@/lib/utils';

/** The admin's one typeface, and its monospace for paths, ids and code. */
const fontSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans'
});

const fontMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono'
});

/** Set on <html>, so the theme's --font-sans / --font-mono resolve everywhere. */
export const fontVariables = cn(fontSans.variable, fontMono.variable);
