import type { CardsBlock } from '@ephoenix/content';
import { uiText } from '@/lib/ui-text';
import { Arrow } from './art';
import { SplitLines } from './split-lines';
import { headingProps } from '@/lib/heading';

/** A cards section shows as the shifts ledger when every card names the old way it replaces. */
export const isShiftsLedger = (data: CardsBlock): boolean =>
  data.items.length > 0 && data.items.every((item) => Boolean(item.before));

/**
 * cards (every card with `before`) → Halyard's shifts: the heading and lead, then one ruled row
 * per card: the old way struck out with red tape → a small arrow → the card title, with its text
 * as the note. Screen readers hear "From <old> to <new>".
 */
export function Shifts({ data, headingId }: { data: CardsBlock; headingId: string }) {
  return (
    <section className='hx-shifts' data-8b-section='shifts' aria-labelledby={headingId}>
      <div className='shifts__head'>
        <SplitLines
          id={headingId}
          className='m-text-2'
          text={data.heading}
          {...headingProps(data, 'h2')}
        />
        {data.intro ? <p className='m-text-6 shifts__lead'>{data.intro}</p> : null}
      </div>
      <ol className='shifts__list' data-8b-items=':scope > li'>
        {data.items.map((item) => (
          <li key={`${item.before}-${item.title}`} className='shifts__row'>
            <span className='m-rule' data-8b-motion='rule' aria-hidden='true' data-8b-enter='94%' />
            <p className='m-text-5 shifts__from'>
              <span className='u-sr'>{uiText.halyard.from} </span>
              <span className='shifts__word'>
                {item.before}
                <span className='shifts__tape' aria-hidden='true' />
              </span>
            </p>
            <Arrow className='shifts__arrow' />
            <p className='m-text-5 shifts__to'>
              <span className='u-sr'>{uiText.halyard.to} </span>
              {item.title}
            </p>
            <p className='m-text shifts__note'>{item.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
