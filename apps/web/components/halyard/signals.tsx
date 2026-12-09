import type { CSSProperties } from 'react';
import { signalBearing } from '@/lib/motion';
import { uiText } from '@/lib/ui-text';
import { SmartLink } from '../smart-link';
import { PeekLink, type PeekCard } from './peek';
import { Arrow } from './art';
import { SplitLines } from './split-lines';
import { headingProps, itemTagOf, type HeadingChoice } from '@/lib/heading';

export interface SignalItem {
  key: string;
  /** Anchor (services: the category slug, so /services#<slug> lands on it). */
  id?: string;
  title: string;
  /** The small uppercase label beside the glyph ("01 · 7 services"). */
  label: string;
  copy?: string | null;
  /** The item's own page (the category's place on /services); none on that page itself. */
  href?: string | null;
  /** Links under the item; with a card, hovering one previews its page. */
  links?: { key: string; title: string; href: string; card?: PeekCard }[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The meta label of the item at `index`: its number and its service count. */
export const signalLabel = (index: number, serviceCount: number) =>
  `${pad(index + 1)} · ${uiText.halyard.serviceCount(serviceCount)}`;

/**
 * Halyard's signals: the heading with its thin uppercase stack and intro, then a numbered list
 * beside a pinned dial. As an item crosses the middle of the screen its name darkens, its tick
 * lights red and the big arrow turns to its bearing (components/motion-kit.tsx). Without motion
 * the list keeps its natural height and the arrow lies level. Any number of items.
 */
export function Signals({
  heading,
  choice,
  intro,
  headingId,
  stack,
  items
}: {
  heading: string | null;
  /** The editor's heading and item title tags and size (null: as designed). */
  choice?: HeadingChoice | null;
  intro?: string | null;
  headingId: string;
  stack: readonly string[];
  items: readonly SignalItem[];
}) {
  const ItemTitle = itemTagOf(choice);
  return (
    <section
      className='hx-signals'
      data-8b-section='signals'
      aria-labelledby={heading ? headingId : undefined}
    >
      <div className='signals__head'>
        {heading ? (
          <SplitLines
            id={headingId}
            className='m-text-2'
            text={heading}
            {...headingProps(choice, 'h2')}
          />
        ) : (
          <span />
        )}
        <p className='m-text-3 signals__stack' aria-hidden='true'>
          {stack.map((word, index) => (
            <span key={word} className='signals__stack-word'>
              {word}
              {index < stack.length - 1 ? <br /> : null}
            </span>
          ))}
        </p>
        {intro ? <p className='m-text signals__intro'>{intro}</p> : null}
      </div>
      <div className='signals__body'>
        <div className='signals__stage'>
          <div className='signals__dial' aria-hidden='true'>
            {items.map((item, index) => (
              <span
                key={item.key}
                className='signals__tick'
                style={{ transform: `rotate(${-signalBearing(index)}deg)` }}
              />
            ))}
          </div>
          <Arrow flow className='signals__arrow' />
        </div>
        <ol className='signals__list' data-8b-items=':scope > li'>
          {items.map((item, index) => (
            <li
              key={item.key}
              id={item.id}
              className='signals__item'
              style={{ '--signals-bearing': signalBearing(index) } as CSSProperties}
            >
              <span
                className='m-rule'
                data-8b-motion='rule'
                aria-hidden='true'
                data-8b-enter='94%'
              />
              <p className='signals__meta'>
                <Arrow className='signals__glyph' />
                <span className='m-text-4'>{item.label}</span>
              </p>
              <ItemTitle className='m-text-5 signals__name'>
                {item.href ? (
                  <SmartLink href={item.href} className='signals__name-link'>
                    {item.title}
                  </SmartLink>
                ) : (
                  item.title
                )}
              </ItemTitle>
              {item.copy ? <p className='m-text signals__copy'>{item.copy}</p> : null}
              {item.links?.length ? (
                <ul className='m-text signals__links'>
                  {item.links.map((link) => (
                    <li key={link.key}>
                      {link.card ? (
                        <PeekLink href={link.href} card={link.card} className='m-link'>
                          {link.title}
                        </PeekLink>
                      ) : (
                        <SmartLink href={link.href} className='m-link'>
                          {link.title}
                        </SmartLink>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
