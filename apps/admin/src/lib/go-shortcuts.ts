import type { NavItem } from '@/types';

/** How long after `g` the second key still counts. */
export const SEQUENCE_MS = 1200;

/** The link a `g`-then-letter sequence goes to, or null. */
export function goTarget(first: string, second: string, links: readonly NavItem[]): string | null {
  if (first.toLowerCase() !== 'g') return null;
  const key = second.toLowerCase();
  return (
    links.find((item) => item.shortcut?.[0] === 'g' && item.shortcut[1] === key && item.url !== '#')
      ?.url ?? null
  );
}
