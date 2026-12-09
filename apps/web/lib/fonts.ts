import { Geist, Source_Serif_4 } from 'next/font/google';

/**
 * The site fonts, self-hosted at build time by next/font (SIL Open Font License 1.1), as Halyard
 * sets them: Source Serif 4 for display lines, names, the logo and the wordmark; Geist for body
 * text, buttons and the small uppercase labels. Both are variable fonts.
 *
 * They expose --font-serif and --font-sans, which styles/tokens.css reads as --font-1 and
 * --font-2. To switch fonts, change the loaders here only.
 *
 * `subsets` is what the page preloads: basic Latin only, the English site's letters. The other
 * subsets (Latin Extended and the rest) keep their @font-face rules and download only when a page
 * uses one of their characters, so they no longer compete with the hero's photo on a slow phone.
 */
export const serifFont = Source_Serif_4({
  subsets: ['latin'],
  weight: 'variable',
  // Halyard sets its display lines with font-variation-settings "opsz" 60.
  axes: ['opsz'],
  display: 'swap',
  variable: '--font-serif'
});

export const sansFont = Geist({
  subsets: ['latin'],
  weight: 'variable',
  display: 'swap',
  variable: '--font-sans'
});

/** Class names that define both font variables, for the root element. */
export const fontVariables = `${serifFont.variable} ${sansFont.variable}`;
