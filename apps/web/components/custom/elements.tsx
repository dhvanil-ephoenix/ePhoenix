import {
  embedSource,
  type CustomElement,
  type HeadingSize,
  type HeadingTag
} from '@ephoenix/content';
import type { CSSProperties } from 'react';
import type { MediaLookup } from '@/lib/media';
import { ButtonLink, Arrow, Shard, shardCut } from '../halyard/art';
import { SplitLines } from '../halyard/split-lines';
import { RichText } from '../rich-text';
import { SmartLink } from '../smart-link';

/*
 * The elements of a custom section (packages/content custom.ts), each drawn with the site's own
 * parts: SplitLines headings, RichText, torn Shard photos, the pill ButtonLinks, the paper Arrow.
 * Nothing here takes a free colour, size or HTML: every choice is a data attribute that
 * styles/halyard/custom.css maps onto the theme.
 */

type Of<T extends CustomElement['type']> = Extract<CustomElement, { type: T }>;

const RATIO: Record<Of<'image'>['ratio'], string | undefined> = {
  auto: undefined,
  '1:1': '1 / 1',
  '4:3': '4 / 3',
  '16:9': '16 / 9',
  '3:4': '3 / 4'
};

function Heading({ el, id }: { el: Of<'heading'>; id?: string }) {
  const size: HeadingSize = el.size ?? 'large';
  return (
    <SplitLines
      as={el.tag as HeadingTag}
      id={id}
      className='custom__heading'
      text={el.text}
      data-heading-size={size}
      data-colour={el.colour ?? undefined}
    />
  );
}

function Image({ el, media }: { el: Of<'image'>; media: MediaLookup }) {
  const image = media[el.image];
  if (!image) return null;
  const style = {
    '--custom-ratio': RATIO[el.ratio],
    '--custom-fx': el.focal ? `${el.focal.x}%` : undefined,
    '--custom-fy': el.focal ? `${el.focal.y}%` : undefined
  } as CSSProperties;
  const photo = (
    <Shard
      image={image}
      cut={el.cut}
      tint={el.tint}
      sizes='(max-width: 760px) 92vw, 50vw'
      className='custom__shard'
    />
  );
  return (
    <figure className='custom__image' data-ratio={el.ratio} style={style}>
      {el.href ? (
        <SmartLink href={el.href} className='custom__image-link'>
          {photo}
        </SmartLink>
      ) : (
        photo
      )}
      {el.caption ? (
        <figcaption className='m-text-4 custom__caption'>{el.caption}</figcaption>
      ) : null}
    </figure>
  );
}

function Frame({ el }: { el: Of<'video'> | Of<'embed'> }) {
  const src = embedSource(el.url, el.type);
  if (!src) return null;
  return (
    <div
      className='custom__frame'
      data-kind={el.type}
      data-height={el.type === 'embed' ? el.height : undefined}
    >
      <iframe
        src={src}
        title={el.title}
        loading='lazy'
        referrerPolicy='strict-origin-when-cross-origin'
        sandbox='allow-scripts allow-same-origin allow-popups allow-forms allow-presentation'
        allow='fullscreen; picture-in-picture; encrypted-media'
        allowFullScreen
      />
    </div>
  );
}

function Cards({ el, media }: { el: Of<'cards'>; media: MediaLookup }) {
  const Title = el.titleTag ?? 'h3';
  return (
    <ul className='custom__cards' data-columns={el.columns}>
      {el.items.map((card, index) => {
        const image = card.image ? media[card.image] : undefined;
        return (
          <li key={index} className='custom__card'>
            {image ? (
              <Shard
                image={image}
                alt=''
                cut={shardCut(index)}
                sizes='(max-width: 760px) 92vw, 30vw'
                className='custom__card-photo'
              />
            ) : null}
            <Title className='m-text-5 custom__card-title'>
              {card.href ? (
                <SmartLink href={card.href} className='custom__card-link'>
                  {card.title}
                </SmartLink>
              ) : (
                card.title
              )}
            </Title>
            {card.text ? <p className='m-text custom__card-text'>{card.text}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** One element's own markup (its placement wrapper is in custom-section.tsx). */
export function CustomElementView({
  el,
  media,
  headingId
}: {
  el: CustomElement;
  media: MediaLookup;
  /** Given to the section's first heading, which names the section. */
  headingId?: string;
}) {
  switch (el.type) {
    case 'heading':
      return <Heading el={el} id={headingId} />;
    case 'eyebrow':
      return <p className='m-text-4 custom__eyebrow'>{el.text}</p>;
    case 'text':
      return <RichText value={el.body} className='custom__text' />;
    case 'image':
      return <Image el={el} media={media} />;
    case 'button':
      return (
        <ButtonLink href={el.href} variant={el.variant}>
          {el.label}
        </ButtonLink>
      );
    case 'list': {
      const List = el.style === 'number' ? 'ol' : 'ul';
      return (
        <List className='m-text custom__list' data-style={el.style}>
          {el.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </List>
      );
    }
    case 'stat':
      return (
        <p className='custom__stat'>
          <span className='custom__stat-value'>{el.value}</span>
          <span className='m-text-4 custom__stat-label'>{el.label}</span>
        </p>
      );
    case 'quote':
      return (
        <figure className='custom__quote'>
          <blockquote>
            <p>{el.text}</p>
          </blockquote>
          {el.cite ? <figcaption className='m-text-4'>{el.cite}</figcaption> : null}
        </figure>
      );
    case 'video':
    case 'embed':
      return <Frame el={el} />;
    case 'arrow':
      return (
        <div className='custom__arrow' data-direction={el.direction} data-length={el.length}>
          <Arrow flow className='custom__arrow-art' />
        </div>
      );
    case 'divider':
      return <hr className='custom__rule' />;
    case 'spacer':
      return <div className='custom__spacer' data-size={el.size} aria-hidden='true' />;
    case 'cards':
      return <Cards el={el} media={media} />;
  }
}
