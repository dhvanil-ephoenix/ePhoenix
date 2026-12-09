import { layoutOf, type StatsBlock } from '@ephoenix/content';
import type { CSSProperties } from 'react';
import { loadStats } from '@/lib/collections';
import { SplitLines } from './split-lines';
import { headingProps } from '@/lib/heading';

/**
 * stats → a numbers ledger in Halyard's language (Halyard has no stats section): the figures in
 * the light display serif (capped at the section-heading size) with their UPPERCASE labels, one
 * column each (at most four per row) between 1px rules. The heading is optional; without it the
 * row reads as part of the section above, with no empty band.
 *
 * The split layout (Design) sets the heading on the left and the figures two by two on the right,
 * larger: the company-highlights band, strongest on the dark tone.
 */
export async function Numbers({ data, headingId }: { data: StatsBlock; headingId: string }) {
  const stats = await loadStats(data.statIds);
  if (!stats.length) return null;
  const split = layoutOf('stats', data) === 'split';
  return (
    <section
      className='hx-numbers'
      data-8b-section='numbers'
      data-layout={split ? 'split' : undefined}
      aria-labelledby={data.heading ? headingId : undefined}
    >
      {data.heading ? (
        <SplitLines
          id={headingId}
          className='m-text-2'
          text={data.heading}
          {...headingProps(data, 'h2')}
        />
      ) : null}
      <dl
        className='numbers__list'
        data-8b-items=':scope > div'
        style={{ '--numbers-cols': split ? 2 : Math.min(stats.length, 4) } as CSSProperties}
      >
        {stats.map((stat) => (
          <div key={stat.id} className='numbers__cell'>
            <span className='m-rule' data-8b-motion='rule' aria-hidden='true' data-8b-enter='94%' />
            <dt className='m-text-4 numbers__label'>{stat.label}</dt>
            <dd className='m-text-2 numbers__value'>{stat.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
