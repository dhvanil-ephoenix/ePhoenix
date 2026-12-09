import { formatCopyright } from '@ephoenix/content';
import { cacheLife } from 'next/cache';

/**
 * The current year for the copyright line. Cached for a day: with Cache Components the clock may
 * only be read inside a cache scope, and the year changes once a year.
 */
export async function currentYear(): Promise<number> {
  'use cache';
  cacheLife('days');
  return new Date().getFullYear();
}

/** The footer copyright: the template from the footer global with {year} and {name}, or "© year name". */
export function copyrightLine(
  template: string | null | undefined,
  name: string,
  year: number
): string {
  return template?.trim()
    ? formatCopyright(template, name, new Date(year, 6, 1))
    : `© ${year} ${name}`;
}
