import type { CSSProperties } from 'react';
import Image from 'next/image';
import type { TabsBlock } from '@ephoenix/content';
import { itemTagOf } from '@/lib/heading';
import type { MediaLookup } from '@/lib/media';
import { RichText } from '../rich-text';
import { ButtonLink, Shard } from './art';
import { HxHead } from './head';

const two = (n: number) => String(n).padStart(2, '0');

/**
 * tabs, stacked cards layout: every item is a large card, its icon (or its number), label and
 * title, its text (a numbered list in it reads as 01–04 rows) and its button on the left, its
 * photo on the right. On wide, tall enough screens the cards stick a little lower each as the
 * page scrolls, so each one slides up over the one before and they stack: plain CSS, no script,
 * and every card's content is in the page. Elsewhere they are a plain list.
 */
export function StackedCards({
  data,
  headingId,
  media
}: {
  data: TabsBlock;
  headingId: string;
  media: MediaLookup;
}) {
  const ItemTitle = itemTagOf(data);
  return (
    <section
      className='hx-stack'
      data-8b-section='tabs'
      data-layout='stack'
      aria-labelledby={headingId}
    >
      <HxHead
        id={headingId}
        heading={data.heading}
        eyebrow={data.eyebrow}
        lead={data.intro}
        choice={data}
      />
      <ol className='stack__list' data-8b-items=':scope > li'>
        {data.items.map((item, index) => {
          const image = item.image ? media[item.image] : undefined;
          const icon = item.icon ? media[item.icon] : undefined;
          return (
            <li
              key={index}
              className={image ? 'stack__card stack__card--media' : 'stack__card'}
              style={{ '--stack-i': index } as CSSProperties}
            >
              <div className='stack__copy'>
                <p className='stack__mark'>
                  {icon ? (
                    <Image
                      className='stack__icon'
                      src={icon.src}
                      alt=''
                      width={icon.width}
                      height={icon.height}
                      sizes='48px'
                    />
                  ) : (
                    <span className='stack__num' aria-hidden='true'>
                      {two(index + 1)}
                    </span>
                  )}
                  {item.title ? <span className='m-text-4 stack__label'>{item.label}</span> : null}
                </p>
                <ItemTitle className='m-text-6 stack__title'>{item.title ?? item.label}</ItemTitle>
                <RichText value={item.body} className='stack__body' />
                {item.link ? (
                  <p className='stack__action'>
                    <ButtonLink href={item.link.href}>{item.link.label}</ButtonLink>
                  </p>
                ) : null}
              </div>
              {image ? (
                <Shard
                  image={image}
                  cut='none'
                  colour
                  sizes='(max-width: 860px) 92vw, 44vw'
                  className='stack__photo'
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
