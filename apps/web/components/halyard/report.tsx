import type { CtaBannerBlock } from '@ephoenix/content';
import Image from 'next/image';
import { loadServiceCategories, loadServices } from '@/lib/catalog/loaders';
import { groupServicesByCategory } from '@/lib/catalog/logic';
import type { MediaImage, MediaLookup } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import { SmartLink } from '../smart-link';
import { Arrow, Badge, Bit, ButtonLink, Shard } from './art';
import { ConsultForm } from './consult-form';
import { SplitLines } from './split-lines';
import { headingProps } from '@/lib/heading';

/**
 * cta_banner → Halyard's report, as a free project consultation: the paper-cut cover (its
 * uppercase title, the FREE badge, the arrow, three loose bits and the logo) beside the heading,
 * the text, a numbered list of the service categories (what we can look at) and the short form
 * (components/halyard/consult-form.tsx), whose button is the banner's button label. The banner's
 * second link, when there is one, sits under the form.
 */
export async function Report({
  data,
  headingId,
  brand,
  logo = null
}: {
  data: CtaBannerBlock;
  headingId: string;
  brand: string;
  /** The site logo, set on the cover in place of the name when there is one. */
  logo?: MediaImage | null;
}) {
  const [categories, services] = await Promise.all([loadServiceCategories(), loadServices()]);
  const names = groupServicesByCategory(categories, services).map((group) => group.category.name);
  const cover = uiText.halyard.consultCover;

  return (
    <section className='hx-report' data-8b-section='report' aria-labelledby={headingId}>
      <div className='report__cover' aria-hidden='true'>
        <span className='m-text-3 report__title'>
          {cover.map((word, index) => (
            <span key={word}>
              {word}
              {index < cover.length - 1 ? <br /> : null}
            </span>
          ))}
        </span>
        <Badge className='report__badge'>{uiText.halyard.free}</Badge>
        <Arrow flow className='report__arrow' />
        <Bit className='report__bit' paper='pink' />
        <Bit className='report__bit' paper='ink' />
        <Bit className='report__bit' paper='pink' />
        {logo ? (
          <Image
            className='report__logo report__logo-image'
            src={logo.src}
            width={logo.width}
            height={logo.height}
            alt=''
            sizes='200px'
          />
        ) : (
          <span className='m-logo report__logo'>{brand}</span>
        )}
      </div>
      <div className='report__body'>
        <SplitLines
          id={headingId}
          className='m-text-2'
          text={data.heading}
          {...headingProps(data, 'h2')}
        />
        {data.text ? <p className='m-text-6 report__lead'>{data.text}</p> : null}
        {names.length ? (
          <ol className='report__chapters' data-8b-items=':scope > li'>
            {names.map((name, index) => (
              <li key={name} className='report__chapter'>
                <span
                  className='m-rule'
                  data-8b-motion='rule'
                  aria-hidden='true'
                  data-8b-enter='94%'
                />
                <span className='m-text-4 report__num'>{index + 1}</span>
                <span className='m-text'>{name}</span>
              </li>
            ))}
          </ol>
        ) : null}
        <ConsultForm services={names} submitLabel={data.cta.label} />
        {data.secondary ? (
          <p className='m-text report__more'>
            <SmartLink href={data.secondary.href} className='m-link'>
              {data.secondary.label}
            </SmartLink>
          </p>
        ) : null}
      </div>
    </section>
  );
}

/**
 * cta_banner in its compact layouts (Design), without the consultation form:
 *   band   one slim row: the heading and text, the buttons at the end
 *   media  a card: the banner's image as a torn shard beside the heading, text and buttons
 *   aside  a tile beside the section before it on the same sheet (components/blocks/sheets.ts)
 */
export function CtaBand({
  data,
  headingId,
  layout,
  media
}: {
  data: CtaBannerBlock;
  headingId: string;
  layout: 'band' | 'media' | 'aside';
  media: MediaLookup;
}) {
  const image = data.image ? media[data.image] : undefined;
  const { as: Title, ...size } = headingProps(data, 'h2');
  return (
    <section
      className='hx-cta'
      data-8b-section='cta'
      data-layout={layout}
      data-image={image ? '' : undefined}
      aria-labelledby={headingId}
    >
      {image && layout !== 'band' ? (
        <Shard
          image={image}
          alt=''
          cut={layout === 'aside' ? 'none' : 'a'}
          sizes={
            layout === 'aside' ? '(max-width: 760px) 100vw, 30vw' : '(max-width: 760px) 100vw, 40vw'
          }
          className='cta__photo'
        />
      ) : null}
      <div className='cta__copy'>
        <Title id={headingId} className='cta__title' {...size}>
          {data.heading}
        </Title>
        {data.text ? <p className='m-text cta__text'>{data.text}</p> : null}
      </div>
      <div className='cta__actions'>
        <ButtonLink href={data.cta.href}>{data.cta.label}</ButtonLink>
        {data.secondary ? (
          <ButtonLink href={data.secondary.href} variant='outline'>
            {data.secondary.label}
          </ButtonLink>
        ) : null}
      </div>
    </section>
  );
}
