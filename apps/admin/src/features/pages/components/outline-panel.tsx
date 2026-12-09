'use client';

import { outlineProblems, type OutlineEntry } from '@ephoenix/content';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/**
 * The page's heading outline as the site will render it (headingOutline in @ephoenix/content),
 * live from the form: each heading indented by its level with its tag, problems marked (no H1 or
 * more than one, a skipped level). Clicking a heading opens its section.
 */
export function OutlinePanel({
  outline,
  onPick
}: {
  outline: readonly OutlineEntry[];
  onPick: (sectionId: string) => void;
}) {
  const { h1Count, skips } = outlineProblems(outline);
  const skipped = new Set(skips.map((skip) => `${skip.sectionId}:${skip.to}:${skip.text}`));
  const h1Problem = h1Count !== 1;
  const problems = (h1Problem ? 1 : 0) + skips.length;

  return (
    <details className='rounded-md border' open={problems > 0}>
      <summary className='flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-medium'>
        <span>Heading outline</span>
        <span className='flex items-center gap-1.5'>
          <Badge variant={h1Problem ? 'destructive' : 'outline'}>
            {h1Count === 1 ? '1 H1' : `${h1Count} H1s`}
          </Badge>
          {skips.length ? (
            <Badge variant='outline' className='border-status-changed'>
              {skips.length === 1 ? '1 skipped level' : `${skips.length} skipped levels`}
            </Badge>
          ) : null}
        </span>
      </summary>
      <div className='border-t px-3 py-2'>
        {h1Problem ? (
          <p className='text-destructive mb-2 text-xs'>
            {h1Count === 0
              ? 'There is no H1. Start with a hero, or set a heading’s tag to H1.'
              : 'Keep one H1 and set the others to H2 or lower.'}
          </p>
        ) : null}
        {outline.length ? (
          <ol className='grid gap-0.5'>
            {outline.map((entry, index) => {
              const skip = skipped.has(`${entry.sectionId}:${entry.tag}:${entry.text}`);
              const extraH1 = entry.level === 1 && h1Count > 1;
              const label = (
                <>
                  <span
                    className={cn(
                      'text-muted-foreground w-7 shrink-0 font-mono text-[11px] uppercase',
                      (skip || extraH1) && 'text-destructive'
                    )}
                  >
                    {entry.tag}
                  </span>
                  <span className='truncate'>{entry.text}</span>
                </>
              );
              const className = 'flex w-full items-baseline gap-2 rounded px-1 py-0.5 text-left';
              return (
                <li key={index} style={{ paddingLeft: `${(entry.level - 1) * 14}px` }}>
                  {entry.sectionId ? (
                    <button
                      type='button'
                      className={cn(className, 'hover:bg-muted')}
                      title={skip ? 'This skips a heading level' : 'Open this section'}
                      onClick={() => onPick(entry.sectionId!)}
                    >
                      {label}
                    </button>
                  ) : (
                    <span className={className} title='The page title'>
                      {label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className='text-muted-foreground text-xs'>No headings yet.</p>
        )}
        <p className='text-muted-foreground mt-2 text-xs'>
          One H1 per page, then H2, H3… going down one level at a time. A heading set to “Paragraph”
          is not part of the outline.
        </p>
      </div>
    </details>
  );
}
