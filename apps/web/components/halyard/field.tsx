import type { CSSProperties } from 'react';
import type { MediaImage } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import { SmartLink } from '../smart-link';
import { Shard, type ShardCut } from './art';
import { SplitLines } from './split-lines';
import { headingProps, type HeadingChoice } from '@/lib/heading';

export interface FieldItem {
  key: string;
  name: string;
  href: string;
  image: MediaImage;
}

/** Field notes holds exactly five photos (Halyard's scene and positions are built for five). */
export const FIELD_COUNT = 5;

/** Halyard's five shard positions: cut, tint, and how each lifts away and starts turned. */
const SHARDS: ReadonlyArray<{
  cut: ShardCut;
  tint: boolean;
  lift: number;
  turn: number;
  from: number;
}> = [
  { cut: 'a', tint: false, lift: -200, turn: -7, from: -16 },
  { cut: 'b', tint: true, lift: -300, turn: 6, from: 11 },
  { cut: 'c', tint: false, lift: -250, turn: -5, from: -7 },
  { cut: 'd', tint: true, lift: -340, turn: 8, from: 14 },
  { cut: 'a', tint: false, lift: -260, turn: -6, from: -10 }
];

/**
 * Halyard's field notes for industries: the heading, then a statement in the display serif (the
 * block intro) over five torn photos that start piled on it and part toward the edges as the
 * stage holds (components/motion-kit.tsx measures the pile). Each caption names the industry and
 * links to its page; the line under the statement links to every industry.
 */
export function Field({
  heading,
  choice,
  statement,
  headingId,
  items,
  total,
  allHref
}: {
  heading: string | null;
  /** The editor's heading and item title tags and size (null: as designed). */
  choice?: HeadingChoice | null;
  statement: string | null;
  headingId: string;
  items: readonly FieldItem[];
  total: number;
  allHref: string;
}) {
  return (
    <section
      className='hx-field'
      data-8b-section='field'
      aria-labelledby={heading ? headingId : undefined}
    >
      <div className='field__head'>
        {heading ? (
          <SplitLines
            id={headingId}
            className='m-text-2'
            text={heading}
            {...headingProps(choice, 'h2')}
          />
        ) : null}
      </div>
      <div className='field__stage'>
        <blockquote className='field__quote'>
          {statement ? <p className='m-text-2 field__words'>{statement}</p> : null}
          <footer className='m-text-4 field__who'>
            <SmartLink href={allHref} className='m-link'>
              {uiText.halyard.industriesCount(total)} · {uiText.halyard.allIndustries}
            </SmartLink>
          </footer>
        </blockquote>
        <ul className='field__shards' data-8b-items=':scope > li' data-8b-fixed={FIELD_COUNT}>
          {items.slice(0, FIELD_COUNT).map((item, index) => {
            const shard = SHARDS[index] ?? SHARDS[0]!;
            return (
              <li
                key={item.key}
                className='field__shard'
                style={
                  {
                    '--field-div-field-lift-translate-to-2': `${shard.lift}px`,
                    '--field-div-field-lift-rotate-to': `${shard.turn}deg`,
                    '--field-figure-field-piece-rotate-from': `${shard.from}deg`
                  } as CSSProperties
                }
              >
                <div className='field__lift'>
                  <figure className='field__piece'>
                    <Shard
                      image={item.image}
                      alt=''
                      cut={shard.cut}
                      tint={shard.tint}
                      sizes='(max-width: 760px) 90vw, 30vw'
                    />
                    <figcaption className='m-text-4 field__cap'>
                      <SmartLink href={item.href} className='field__cap-link'>
                        {item.name}
                      </SmartLink>
                    </figcaption>
                  </figure>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
