import { layoutOf, type CardsBlock } from '@ephoenix/content';
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import type { MediaLookup } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import { SmartLink } from '../smart-link';
import { Arrow, Shard, shardCut } from './art';
import { Carousel } from './carousel';
import { HxHead } from './head';
import { itemTagOf } from '@/lib/heading';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A linked title's text with the arrow after it: the last word and the arrow are held together
 * (index__tail, no break inside), so the arrow never wraps onto a line of its own; when the line
 * is full, the last word goes down with it.
 */
export function TitleWithArrow({ title }: { title: string }) {
  const text = title.trim();
  const cut = text.lastIndexOf(' ');
  const head = cut > 0 ? text.slice(0, cut + 1) : '';
  const last = cut > 0 ? text.slice(cut + 1) : text;
  return (
    <>
      {head}
      <span className='index__tail'>
        {last}
        <Arrow className='index__glyph' />
      </span>
    </>
  );
}

/** The disclosure icon: the round arrow that turns down when the row opens. */
export function DiscloseIcon() {
  return (
    <span className='m-disclose__icon' aria-hidden='true'>
      <svg viewBox='0 0 16 16'>
        <path d='M1 8h12M9 3.5 13.5 8 9 12.5' />
      </svg>
    </span>
  );
}

/**
 * cards (other than the shifts ledger) → an index in Halyard's language: the eyebrow, heading
 * and intro, then numbered cells between 1px rules in the block's 2, 3 or 4 columns (one on
 * phones): the number, the title in the display serif, the text in grey, a glyph arrow when the
 * card links somewhere, and its photo as a small torn shard when it has one. Problem cards number
 * in vermilion.
 *
 * Layouts (Design): grid (as designed); carousel (the cells in a sideways carousel, as many in
 * view as the block's columns); expand (each cell's text behind its title, opened with the round
 * arrow); bento (the first cell large, cells on plates, photos as tiles).
 */
export function IndexList({
  data,
  headingId,
  media
}: {
  data: CardsBlock;
  headingId: string;
  media: MediaLookup;
}) {
  const ItemTitle = itemTagOf(data);
  const layout = layoutOf('cards', data);

  const cell = (item: CardsBlock['items'][number], index: number): ReactNode => {
    const image = item.image ? media[item.image] : undefined;
    const text = item.text && item.text.trim() !== item.title.trim() ? item.text : null;
    const photo = image ? (
      <Shard
        image={image}
        cut={layout === 'bento' ? 'none' : shardCut(index)}
        sizes={
          layout === 'bento' && index === 0
            ? '(max-width: 760px) 100vw, 60vw'
            : '(max-width: 760px) 100vw, 30vw'
        }
        className='index__photo'
      />
    ) : null;
    const num = (
      <span className='m-text-4 index__num' aria-hidden='true'>
        {pad(index + 1)}
      </span>
    );
    if (layout === 'expand' && text) {
      return (
        <>
          {photo}
          {/* One open at a time: details that share a name close each other. */}
          <details name={`${headingId}-cards`} className='m-disclose index__disclose'>
            <summary className='m-disclose__summary'>
              <span className='index__summary'>
                {num}
                <ItemTitle className='m-text-5 index__title'>{item.title}</ItemTitle>
              </span>
              <DiscloseIcon />
            </summary>
            <div className='m-disclose__body'>
              <p className='m-text index__text'>{text}</p>
              {item.href ? (
                <p className='m-text index__more'>
                  <SmartLink href={item.href} className='m-link'>
                    {uiText.catalog.readMore}
                  </SmartLink>
                </p>
              ) : null}
            </div>
          </details>
        </>
      );
    }
    return (
      <>
        <span className='m-rule' data-8b-motion='rule' aria-hidden='true' data-8b-enter='94%' />
        {photo}
        {num}
        <ItemTitle className='m-text-5 index__title'>
          {item.href ? (
            <SmartLink href={item.href} className='index__link'>
              <TitleWithArrow title={item.title} />
            </SmartLink>
          ) : (
            item.title
          )}
        </ItemTitle>
        {text ? <p className='m-text index__text'>{text}</p> : null}
      </>
    );
  };

  return (
    <section
      className='hx-index'
      data-8b-section='index'
      data-variant={data.variant}
      data-layout={layout}
      aria-labelledby={headingId}
      style={{ '--index-cols': data.columns } as CSSProperties}
    >
      <HxHead
        id={headingId}
        heading={data.heading}
        eyebrow={data.eyebrow}
        lead={data.intro}
        choice={data}
      />
      {layout === 'carousel' ? (
        <Carousel
          label={data.heading}
          className='index__carousel'
          slideClassName='index__cell'
          // Keyed: an array of elements passed to a client component is checked for keys.
          slides={data.items.map((item, index) => (
            <Fragment key={index}>{cell(item, index)}</Fragment>
          ))}
        />
      ) : (
        <ol className='index__grid' data-8b-items=':scope > li'>
          {data.items.map((item, index) => (
            <li
              key={index}
              className='index__cell'
              data-photo={layout === 'bento' && item.image && media[item.image] ? '' : undefined}
            >
              {cell(item, index)}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
