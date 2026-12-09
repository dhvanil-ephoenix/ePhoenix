'use client';

import { Badge } from '@/components/ui/badge';
import { themeContrastPairs, type WcagLevel } from '@/lib/contrast';

const VARIANT: Record<WcagLevel, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  AAA: 'default',
  AA: 'default',
  'AA large': 'outline',
  fail: 'destructive'
};

/** Live WCAG contrast for the colour pairs the public site renders. */
export function ContrastCheck({
  theme
}: {
  theme: { primary?: string; secondary?: string; dark?: string; tint?: string };
}) {
  const pairs = themeContrastPairs({
    primary: theme.primary ?? '',
    secondary: theme.secondary ?? '',
    dark: theme.dark ?? '',
    tint: theme.tint ?? ''
  });
  return (
    <section aria-labelledby='contrast-title' className='rounded-lg border p-4'>
      <h3 id='contrast-title' className='text-sm font-medium'>
        Contrast check (WCAG 2.2)
      </h3>
      <p className='text-muted-foreground mt-1 text-sm'>
        Normal text needs at least 4.5:1 (AA). 3:1 is only enough for large text.
      </p>
      <ul className='mt-3 grid gap-2'>
        {pairs.map((pair) => (
          <li key={pair.label} className='flex flex-wrap items-center gap-3 text-sm'>
            <span
              aria-hidden='true'
              className='inline-flex h-8 w-16 items-center justify-center rounded border text-xs font-semibold'
              style={
                pair.ratio === null
                  ? undefined
                  : { color: pair.foreground, background: pair.background }
              }
            >
              Aa
            </span>
            <span className='min-w-0 flex-1'>{pair.label}</span>
            <span className='tabular-nums'>
              {pair.ratio === null ? 'Invalid colour' : `${pair.ratio.toFixed(2)}:1`}
            </span>
            {pair.level && <Badge variant={VARIANT[pair.level]}>{pair.level}</Badge>}
          </li>
        ))}
      </ul>
    </section>
  );
}
