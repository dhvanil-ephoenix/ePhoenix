import Image from 'next/image';
import { itemTagOf, type HeadingChoice } from '@/lib/heading';
import type { MediaImage } from '@/lib/media';
import { SmartLink } from '../smart-link';
import { Arrow, Shard } from './art';
import { Carousel } from './carousel';
import { HxHead } from './head';

export interface GalleryItem {
  key: string;
  href: string;
  name: string;
  text: string;
  /** A small square mark; without one the card shows its number. */
  icon: MediaImage | null;
  /** Shown over the card on hover and focus (always, dimmed, on touch screens). */
  photo: MediaImage | null;
}

const two = (n: number) => String(n).padStart(2, '0');

/**
 * collection_grid, gallery layout (industries or services): a sideways row of tall cards with
 * hairlines between them, each its icon (or number) on a tinted square, its name and a line. On
 * hover or keyboard focus the card's photo fades in under its name, with the line and a "view"
 * cue. Built on the shared carousel (snap scroll, arrows, autoplay that holds on hover and focus).
 * The name is the link; it stretches over the whole card.
 */
export function Gallery({
  headingId,
  heading,
  choice,
  intro,
  label,
  cue,
  items
}: {
  headingId: string;
  heading: string | null;
  choice?: HeadingChoice | null;
  intro?: string | null;
  /** The carousel's name for screen readers when the section has no heading. */
  label: string;
  /** The "view" cue on each card, e.g. View industry. */
  cue: string;
  items: readonly GalleryItem[];
}) {
  if (!items.length) return null;
  const Title = itemTagOf(choice);
  return (
    <section
      className='hx-gallery'
      data-8b-section='gallery'
      aria-labelledby={heading ? headingId : undefined}
    >
      <HxHead id={headingId} heading={heading} lead={intro} choice={choice} />
      <Carousel
        label={heading ?? label}
        className='gallery__carousel'
        slides={items.map((item, index) => (
          <article
            key={item.key}
            className='gallery__card'
            data-photo={item.photo ? '' : undefined}
          >
            {item.photo ? (
              <Shard
                image={item.photo}
                alt=''
                cut='none'
                colour
                sizes='(max-width: 760px) 80vw, 26vw'
                className='gallery__photo'
              />
            ) : null}
            <span className='gallery__mark' aria-hidden='true'>
              {item.icon ? (
                <Image
                  className='gallery__icon'
                  src={item.icon.src}
                  alt=''
                  width={item.icon.width}
                  height={item.icon.height}
                  sizes='40px'
                />
              ) : (
                <span className='m-text-4 gallery__num'>{two(index + 1)}</span>
              )}
            </span>
            <div className='gallery__copy'>
              <Title className='m-text-5 gallery__name'>
                <SmartLink href={item.href} className='gallery__link'>
                  {item.name}
                </SmartLink>
              </Title>
              <p className='m-text gallery__text'>{item.text}</p>
              <span className='m-text-4 gallery__cue' aria-hidden='true'>
                {cue}
                <Arrow className='gallery__arrow' />
              </span>
            </div>
          </article>
        ))}
      />
    </section>
  );
}
