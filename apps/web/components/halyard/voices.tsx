import { layoutOf, type TestimonialsBlock } from '@ephoenix/content';
import Image from 'next/image';
import { loadTestimonials } from '@/lib/collections';
import { isLogo, loadMediaMany, type MediaImage } from '@/lib/media';
import { Arrow, Shard, shardCut, type ShardCut } from './art';
import { Carousel } from './carousel';
import { HxHead } from './head';
import { SplitLines } from './split-lines';
import { headingProps } from '@/lib/heading';

/** Up to two initials from a name ("Priya Shah" → "PS"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts.at(-1)] : parts;
  return letters.map((part) => part?.[0]?.toUpperCase() ?? '').join('');
}

/**
 * testimonials → Halyard's voices: the heading and intro, then a sideways track threaded on the
 * paper shaft, one card per testimonial: the person's photo as a torn red-duotone shard when
 * there is one, otherwise a paper-cut plate with their initials (no stand-in faces); then the
 * name, the role and company, and the quote. The stage holds while the track runs sideways
 * (components/motion-kit.tsx measures it), for any number of cards.
 */
export async function Voices({ data, headingId }: { data: TestimonialsBlock; headingId: string }) {
  const testimonials = await loadTestimonials(data.testimonialIds);
  if (!testimonials.length) return null;
  const media = await loadMediaMany(testimonials.map((t) => t.avatar_media_id));
  if (layoutOf('testimonials', data) === 'carousel') {
    return (
      <QuoteCarousel data={data} headingId={headingId} testimonials={testimonials} media={media} />
    );
  }

  return (
    <section
      className='hx-voices'
      data-8b-section='voices'
      aria-labelledby={data.heading ? headingId : undefined}
    >
      <div className='voices__pin'>
        <div className='voices__head'>
          {data.heading ? (
            <SplitLines
              id={headingId}
              className='m-text-2'
              text={data.heading}
              {...headingProps(data, 'h2')}
            />
          ) : null}
          {data.intro ? <p className='m-text voices__intro'>{data.intro}</p> : null}
        </div>
        <div className='voices__track'>
          <Arrow className='voices__thread' />
          <ul className='voices__list' data-8b-items=':scope > li'>
            {testimonials.map((testimonial, index) => {
              const photo = testimonial.avatar_media_id
                ? media[testimonial.avatar_media_id]
                : undefined;
              const role = [testimonial.role, testimonial.company].filter(Boolean).join(' · ');
              return (
                <li key={testimonial.id} className='voices__card'>
                  {photo && isLogo(photo) ? (
                    <LogoPlate
                      image={photo}
                      cut={shardCut(index + 1)}
                      sizes='(max-width: 960px) 50vw, 280px'
                      className='voices__photo'
                    />
                  ) : photo ? (
                    <Shard
                      image={photo}
                      alt={testimonial.author}
                      cut={shardCut(index + 1)}
                      tint
                      sizes='(max-width: 960px) 74vw, 400px'
                      className='voices__photo'
                    />
                  ) : (
                    <div
                      className='m-shard voices__photo voices__plate'
                      data-cut={shardCut(index + 1)}
                      aria-hidden='true'
                    >
                      <span className='voices__initials'>{initials(testimonial.author)}</span>
                      <span className='m-shard__tint' />
                    </div>
                  )}
                  <h3 className='m-text-5 voices__name'>{testimonial.author}</h3>
                  {role ? <p className='m-text-4 voices__role'>{role}</p> : null}
                  <blockquote className='m-text voices__line'>
                    <p>“{testimonial.quote}”</p>
                  </blockquote>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

type Testimonial = Awaited<ReturnType<typeof loadTestimonials>>[number];

/**
 * A company's logo where a testimonial has no face (lib/media.ts isLogo): on a paper plate with
 * the same torn cut, the logo whole and in its own colours, never cropped or tinted.
 */
function LogoPlate({
  image,
  cut,
  sizes,
  className,
  alt
}: {
  image: MediaImage;
  cut: ShardCut;
  sizes: string;
  className: string;
  /** Overrides the media alt text ('' when the company is named beside it). */
  alt?: string;
}) {
  return (
    <div className={`m-shard ${className} voices__logo-plate`} data-cut={cut}>
      <Image
        className='voices__logo'
        src={image.src}
        alt={alt ?? image.alt}
        width={image.width}
        height={image.height}
        sizes={sizes}
        loading='lazy'
      />
    </div>
  );
}

/**
 * A person's face: their photo as a small torn shard, their company's logo on a plate, or a plate
 * with their initials.
 */
export function QuoteFace({
  testimonial,
  photo,
  index
}: {
  testimonial: Testimonial;
  photo: MediaImage | undefined;
  index: number;
}) {
  if (photo && isLogo(photo)) {
    return (
      <LogoPlate
        image={photo}
        alt=''
        cut={shardCut(index + 1)}
        sizes='96px'
        className='quotes__face'
      />
    );
  }
  return photo ? (
    <Shard
      image={photo}
      alt=''
      cut={shardCut(index + 1)}
      tint
      sizes='96px'
      className='quotes__face'
    />
  ) : (
    <div
      className='m-shard quotes__face voices__plate'
      data-cut={shardCut(index + 1)}
      aria-hidden='true'
    >
      <span className='voices__initials'>{initials(testimonial.author)}</span>
      <span className='m-shard__tint' />
    </div>
  );
}

/**
 * testimonials, carousel layout: one quote at a time in the display serif, the person's face,
 * name and role under it, with the carousel's round arrows and "1 of N".
 */
function QuoteCarousel({
  data,
  headingId,
  testimonials,
  media
}: {
  data: TestimonialsBlock;
  headingId: string;
  testimonials: readonly Testimonial[];
  media: Awaited<ReturnType<typeof loadMediaMany>>;
}) {
  return (
    <section
      className='hx-quotes'
      data-8b-section='quotes'
      aria-labelledby={data.heading ? headingId : undefined}
    >
      <HxHead id={headingId} heading={data.heading} lead={data.intro} choice={data} />
      <Carousel
        label={data.heading ?? 'Testimonials'}
        // One whole quote at a time: longer to read than a card.
        interval={8000}
        slides={testimonials.map((testimonial, index) => {
          const photo = testimonial.avatar_media_id
            ? media[testimonial.avatar_media_id]
            : undefined;
          const role = [testimonial.role, testimonial.company].filter(Boolean).join(' · ');
          return (
            <figure key={testimonial.id} className='quotes__slide'>
              <blockquote className='quotes__line'>
                <p>“{testimonial.quote}”</p>
              </blockquote>
              <figcaption className='quotes__by'>
                <QuoteFace testimonial={testimonial} photo={photo} index={index} />
                <span>
                  <span className='m-text-5 quotes__name'>{testimonial.author}</span>
                  {role ? <span className='m-text-4 quotes__role'>{role}</span> : null}
                </span>
              </figcaption>
            </figure>
          );
        })}
      />
    </section>
  );
}
