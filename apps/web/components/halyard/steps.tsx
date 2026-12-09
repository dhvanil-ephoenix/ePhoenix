import { layoutOf, type ProcessBlock } from '@ephoenix/content';
import type { CSSProperties } from 'react';
import { Arrow } from './art';
import { HxHead } from './head';
import { itemTagOf } from '@/lib/heading';

/**
 * process → numbered steps in Halyard's ledger: per step a 1px rule, the number as a label, the
 * paper glyph arrow, then the title in the display serif and its text in grey. The columns
 * layout (Design) sets the steps side by side, up to four to a row, each under its rule.
 */
export function Steps({ data, headingId }: { data: ProcessBlock; headingId: string }) {
  const ItemTitle = itemTagOf(data);
  return (
    <section
      className='hx-steps'
      data-8b-section='steps'
      data-layout={layoutOf('process', data)}
      aria-labelledby={headingId}
      style={{ '--steps-cols': Math.min(data.steps.length, 4) } as CSSProperties}
    >
      <HxHead id={headingId} heading={data.heading} lead={data.intro} choice={data} />
      <ol className='steps__list' data-8b-items=':scope > li'>
        {data.steps.map((step, index) => (
          <li key={index} className='steps__row'>
            <span className='m-rule' data-8b-motion='rule' aria-hidden='true' data-8b-enter='94%' />
            <span className='m-text-4 steps__num' aria-hidden='true'>
              {String(index + 1).padStart(2, '0')}
            </span>
            <Arrow className='steps__glyph' />
            <div className='steps__copy'>
              <ItemTitle className='m-text-5'>{step.title}</ItemTitle>
              <p className='m-text steps__text'>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
