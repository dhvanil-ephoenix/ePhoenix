import type { CSSProperties } from 'react';
import type { EngagementBlock } from '@ephoenix/content';
import { itemTagOf } from '@/lib/heading';
import { uiText } from '@/lib/ui-text';
import { ButtonLink } from './art';
import { HxHead } from './head';

const two = (n: number) => String(n).padStart(2, '0');

/**
 * engagement → the section head, then a card per way of working, side by side and level: its
 * number, name, tagline, who it is best for, what it includes (a checked list) and its button
 * pinned to the foot. The recommended one is filled with the ink colour (the palette roles swap,
 * as on the dark sheet) and raised, with a tag. A card lifts and draws its top rule on hover. On
 * narrow screens the cards stack.
 */
export function Engagement({ data, headingId }: { data: EngagementBlock; headingId: string }) {
  const Name = itemTagOf(data);
  return (
    <section className='hx-engage' data-8b-section='engagement' aria-labelledby={headingId}>
      <HxHead
        id={headingId}
        heading={data.heading}
        eyebrow={data.eyebrow}
        lead={data.intro}
        choice={data}
      />
      <ul
        className='engage__list'
        style={{ '--engage-count': data.models.length } as CSSProperties}
      >
        {data.models.map((model, index) => (
          <li
            key={index}
            className='engage__card'
            data-recommended={model.recommended ? '' : undefined}
            style={{ '--engage-i': index } as CSSProperties}
          >
            <span className='engage__num' aria-hidden='true'>
              {two(index + 1)}
            </span>
            <Name className='m-text-5 engage__name'>{model.name}</Name>
            {model.recommended ? (
              <p className='m-text-4 engage__badge'>{uiText.engagement.recommended}</p>
            ) : null}
            {model.tagline ? <p className='m-text-6 engage__tagline'>{model.tagline}</p> : null}
            {model.bestFor ? (
              <p className='m-text engage__best'>
                <span className='m-text-4 engage__label'>{uiText.engagement.bestFor}</span>
                {model.bestFor}
              </p>
            ) : null}
            {model.points.length ? (
              <ul className='m-text engage__points'>
                {model.points.map((point, i) => (
                  <li key={i}>{point}</li>
                ))}
              </ul>
            ) : null}
            {model.link ? (
              <p className='engage__action'>
                <ButtonLink
                  href={model.link.href}
                  variant={model.recommended ? 'solid' : 'outline'}
                >
                  {model.link.label}
                </ButtonLink>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
