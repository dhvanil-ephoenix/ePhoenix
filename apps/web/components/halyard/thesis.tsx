import type { HeroBlock } from '@ephoenix/content';
import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';
import type { MediaLookup } from '@/lib/media';
import { Arrow, Bit, ButtonLink } from './art';
import { HeroFlag } from './hero-flag';
import { headingProps } from '@/lib/heading';

const driftA = {
  '--drift-translate-y-from': '90px',
  '--drift-translate-y-to': '-120px'
} as CSSProperties;
const driftB = {
  '--drift-translate-y-from': '-40px',
  '--drift-translate-y-to': '80px',
  '--drift-rotate-from': '14deg',
  '--drift-rotate-to': '-10deg'
} as CSSProperties;

/** The headline, lead, buttons and facts line, shared by both layouts. */
function ThesisCopy({
  data,
  headingId,
  isFirst,
  children
}: {
  data: HeroBlock;
  headingId: string;
  isFirst: boolean;
  /** Placed right after the headline (the photo layout's arrow). */
  children?: ReactNode;
}) {
  const { as: Heading, ...size } = headingProps(data, isFirst ? 'h1' : 'h2');
  return (
    <div className='thesis__body'>
      <Heading id={headingId} className='m-text-2 thesis__title' {...size}>
        {data.headline}
      </Heading>
      {children}
      {data.subline ? <p className='m-text-6 thesis__lead'>{data.subline}</p> : null}
      {data.primaryCta || data.secondaryCta ? (
        <div className='thesis__actions'>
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
      {data.messages.length ? (
        <p className='m-text-4 thesis__facts'>{data.messages.join(' · ')}</p>
      ) : null}
    </div>
  );
}

/**
 * hero (with messages) → the first screen.
 *
 * With its photo: the photo fills the screen (framed on the hero's focal point, loaded as the
 * LCP, in its own colours), navy gradients darken its empty side, and the headline (80px at
 * most), lead, light buttons and facts line sit there in light type, with a flowing paper arrow
 * pointing across at the people and two drifting paper bits. The fixed header reads light over
 * it until the page moves (styles/halyard/nav.css).
 *
 * Without a photo: Halyard's layout, the tall flowing arrow on the left and the text on the
 * right. The headline is the page's h1 when it is the first block.
 */
export function Thesis({
  data,
  headingId,
  isFirst,
  media = {}
}: {
  data: HeroBlock;
  headingId: string;
  isFirst: boolean;
  media?: MediaLookup;
}) {
  const photo = data.image ? media[data.image] : undefined;

  if (!photo) {
    return (
      <section className='hx-thesis' data-8b-section='thesis' aria-labelledby={headingId}>
        <div className='thesis__dock' aria-hidden='true'>
          <Arrow flow className='thesis__arrow' />
        </div>
        <ThesisCopy data={data} headingId={headingId} isFirst={isFirst} />
      </section>
    );
  }

  const focal = data.focal ?? { x: 50, y: 50 };
  return (
    <section
      className='hx-thesis'
      data-photo=''
      data-8b-section='thesis'
      aria-labelledby={headingId}
      style={{ '--thesis-focal': `${focal.x}% ${focal.y}%` } as CSSProperties}
    >
      <div className='thesis__photo'>
        <Image
          className='thesis__img'
          src={photo.src}
          alt={photo.alt}
          fill
          sizes='100vw'
          preload={isFirst}
          loading={isFirst ? 'eager' : 'lazy'}
          fetchPriority={isFirst ? 'high' : 'auto'}
        />
      </div>
      <HeroFlag />
      <span className='thesis__shade' aria-hidden='true' />
      <Bit drift className='thesis__bit thesis__bit--a' style={driftA} />
      <Bit drift paper='pink' className='thesis__bit thesis__bit--b' style={driftB} />
      <ThesisCopy data={data} headingId={headingId} isFirst={isFirst}>
        <div className='thesis__across' aria-hidden='true'>
          <Arrow flow className='thesis__arrow' />
        </div>
      </ThesisCopy>
    </section>
  );
}
