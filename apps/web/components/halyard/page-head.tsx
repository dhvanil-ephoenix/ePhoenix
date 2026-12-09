import type { HeroBlock } from '@ephoenix/content';
import type { MediaLookup } from '@/lib/media';
import { Arrow, ButtonLink, Shard } from './art';
import { headingProps } from '@/lib/heading';

/**
 * hero (without messages) → the inner-page head in Halyard's language (Halyard has one page, so
 * no original): a short flowing arrow pointing down beside the title (64px at most), the lead in
 * Geist 300, the solid and outline pills, and the page photo as a torn red-duotone shard on the
 * right. Compact: no full-screen height. The title is the page's h1 when it is the first block.
 */
export function PageHead({
  data,
  media,
  headingId,
  isFirst
}: {
  data: HeroBlock;
  media: MediaLookup;
  headingId: string;
  isFirst: boolean;
}) {
  const { as: Heading, ...size } = headingProps(data, isFirst ? 'h1' : 'h2');
  const image = data.image ? media[data.image] : undefined;
  return (
    <section
      className={image ? 'hx-pagehead pagehead--photo' : 'hx-pagehead'}
      data-8b-section='page-head'
      aria-labelledby={headingId}
    >
      <div className='pagehead__dock' aria-hidden='true'>
        <Arrow flow className='pagehead__arrow' />
      </div>
      <div className='pagehead__body'>
        <Heading id={headingId} className='pagehead__title' {...size}>
          {data.headline}
        </Heading>
        {data.subline ? <p className='m-text-6 pagehead__lead'>{data.subline}</p> : null}
        {data.primaryCta || data.secondaryCta ? (
          <div className='pagehead__actions'>
            {data.primaryCta ? (
              <ButtonLink href={data.primaryCta.href}>{data.primaryCta.label}</ButtonLink>
            ) : null}
            {data.secondaryCta ? (
              <ButtonLink href={data.secondaryCta.href} variant='outline'>
                {data.secondaryCta.label}
              </ButtonLink>
            ) : null}
          </div>
        ) : null}
      </div>
      {image ? (
        <Shard
          image={image}
          cut='b'
          tint
          sizes='(max-width: 760px) 100vw, 40vw'
          className='pagehead__photo'
          priority={isFirst}
        />
      ) : null}
    </section>
  );
}
