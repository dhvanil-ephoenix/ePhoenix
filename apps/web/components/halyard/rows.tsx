import type { ItemTag } from '@ephoenix/content';
import type { ReactNode } from 'react';
import type { MediaImage } from '@/lib/media';
import { SmartLink } from '../smart-link';
import { Arrow, Shard, shardCut } from './art';
import { Carousel } from './carousel';
import { HxHead } from './head';
import { itemTagOf, type HeadingChoice } from '@/lib/heading';

export interface RowItem {
  key: string;
  title: string;
  href: string;
  text?: string | null;
  /** The small UPPERCASE line over the title (a post's date and reading time). */
  meta?: ReactNode;
  image?: MediaImage | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Ruled rows in Halyard's language (its signals and report chapters): per row a number, the title
 * in the display serif as a link, a grey summary and, when there is one, a small torn photo; a
 * glyph arrow leads to the page. Used for the industry index, the journal (blog posts) and the
 * related links under a detail page.
 */
export function LedgerRows({
  items,
  itemTag: ItemTitle = 'h3'
}: {
  items: readonly RowItem[];
  /** The tag of each row's title. */
  itemTag?: ItemTag;
}) {
  return (
    <ol className='hx-rows' data-8b-items=':scope > li'>
      {items.map((item, index) => (
        <li key={item.key} className={item.image ? 'rows__row rows__row--media' : 'rows__row'}>
          <span className='m-rule' data-8b-motion='rule' aria-hidden='true' data-8b-enter='94%' />
          <span className='m-text-4 rows__num'>{pad(index + 1)}</span>
          <div className='rows__copy'>
            {item.meta ? <p className='m-text-4 rows__meta'>{item.meta}</p> : null}
            <ItemTitle className='m-text-5 rows__title'>
              <SmartLink href={item.href} className='rows__link'>
                {item.title}
              </SmartLink>
            </ItemTitle>
            {item.text && item.text.trim() !== item.title.trim() ? (
              <p className='m-text rows__text'>{item.text}</p>
            ) : null}
          </div>
          {item.image ? (
            <Shard
              image={item.image}
              alt=''
              cut={shardCut(index)}
              sizes='220px'
              className='rows__photo'
            />
          ) : null}
          <Arrow className='rows__glyph' />
        </li>
      ))}
    </ol>
  );
}

/** A section of ledger rows under a Halyard head (listings and related links). */
export function RowsSection({
  headingId,
  heading,
  choice,
  intro,
  items,
  name,
  children
}: {
  headingId: string;
  heading: string | null;
  /** The editor's heading and item title tags and size (null: as designed). */
  choice?: HeadingChoice | null;
  intro?: string | null;
  items: readonly RowItem[];
  name: string;
  children?: ReactNode;
}) {
  if (!items.length && !children) return null;
  return (
    <section
      className='hx-list'
      data-8b-section={name}
      aria-labelledby={heading ? headingId : undefined}
    >
      <HxHead id={headingId} heading={heading} lead={intro} choice={choice} />
      {items.length ? <LedgerRows items={items} itemTag={itemTagOf(choice)} /> : null}
      {children}
    </section>
  );
}

/** Listing rows as a carousel of cards (the carousel layout): photo, meta line, title, summary. */
export function RowsCarousel({
  headingId,
  heading,
  choice,
  intro,
  items,
  name
}: {
  headingId: string;
  heading: string | null;
  choice?: HeadingChoice | null;
  intro?: string | null;
  items: readonly RowItem[];
  name: string;
}) {
  if (!items.length) return null;
  const ItemTitle = itemTagOf(choice);
  return (
    <section
      className='hx-list hx-list--carousel'
      data-8b-section={name}
      aria-labelledby={heading ? headingId : undefined}
    >
      <HxHead id={headingId} heading={heading} lead={intro} choice={choice} />
      <Carousel
        label={heading ?? name}
        className='rows__carousel'
        slides={items.map((item, index) => (
          <article key={item.key} className='rows__card'>
            {item.image ? (
              <Shard
                image={item.image}
                alt=''
                cut={index % 2 ? 'c' : 'none'}
                sizes='(max-width: 760px) 90vw, 30vw'
                className='rows__cardphoto'
              />
            ) : null}
            {item.meta ? <p className='m-text-4 rows__meta'>{item.meta}</p> : null}
            <ItemTitle className='m-text-5 rows__title'>
              <SmartLink href={item.href} className='rows__link'>
                {item.title}
                <Arrow className='rows__cardglyph' />
              </SmartLink>
            </ItemTitle>
            {item.text && item.text.trim() !== item.title.trim() ? (
              <p className='m-text rows__text'>{item.text}</p>
            ) : null}
          </article>
        ))}
      />
    </section>
  );
}
