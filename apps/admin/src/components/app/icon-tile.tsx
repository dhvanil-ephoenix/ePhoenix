import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * The tints a tile can take. Written out in full so the styles are generated; soft in light and
 * dark, so a page of tiles stays calm.
 */
const TILE_COLORS = {
  red: 'bg-red-500/10 text-red-600 dark:bg-red-400/15 dark:text-red-300',
  orange: 'bg-orange-500/10 text-orange-600 dark:bg-orange-400/15 dark:text-orange-300',
  amber: 'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  yellow: 'bg-yellow-500/15 text-yellow-700 dark:bg-yellow-400/15 dark:text-yellow-300',
  green: 'bg-green-500/10 text-green-700 dark:bg-green-400/15 dark:text-green-300',
  emerald: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
  teal: 'bg-teal-500/10 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300',
  cyan: 'bg-cyan-500/10 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300',
  sky: 'bg-sky-500/10 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  blue: 'bg-blue-500/10 text-blue-600 dark:bg-blue-400/15 dark:text-blue-300',
  indigo: 'bg-indigo-500/10 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300',
  violet: 'bg-violet-500/10 text-violet-600 dark:bg-violet-400/15 dark:text-violet-300',
  purple: 'bg-purple-500/10 text-purple-600 dark:bg-purple-400/15 dark:text-purple-300',
  fuchsia: 'bg-fuchsia-500/10 text-fuchsia-600 dark:bg-fuchsia-400/15 dark:text-fuchsia-300',
  pink: 'bg-pink-500/10 text-pink-600 dark:bg-pink-400/15 dark:text-pink-300',
  rose: 'bg-rose-500/10 text-rose-600 dark:bg-rose-400/15 dark:text-rose-300',
  stone: 'bg-stone-500/12 text-stone-600 dark:bg-stone-400/15 dark:text-stone-300',
  zinc: 'bg-zinc-500/12 text-zinc-600 dark:bg-zinc-400/15 dark:text-zinc-300'
} as const;

export type TileColor = keyof typeof TILE_COLORS;

/** A small tinted square holding an icon: how a block or element is recognised at a glance. */
export function IconTile({
  color,
  icon,
  size = 'md',
  className
}: {
  color: TileColor;
  icon: ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <span
      aria-hidden='true'
      className={cn(
        'flex shrink-0 items-center justify-center',
        size === 'sm' ? 'size-6 rounded' : 'size-8 rounded-md',
        TILE_COLORS[color],
        className
      )}
    >
      {icon}
    </span>
  );
}
