import type { CSSProperties } from 'react';
import type { LeadFormBlock } from '@ephoenix/content';
import { loadTestimonials } from '@/lib/collections';
import { mailtoLink, telLink } from '@/lib/links';
import { loadMediaMany, type MediaLookup } from '@/lib/media';
import type { SiteContact } from '@/lib/site-data';
import { uiText } from '@/lib/ui-text';
import { SmartLink } from '../smart-link';
import { LeadForm } from '../blocks/lead-form';
import { Arrow, Bit } from './art';
import { Carousel } from './carousel';
import { QuoteFace } from './voices';
import { SplitLines } from './split-lines';
import { headingProps } from '@/lib/heading';

type Testimonial = Awaited<ReturnType<typeof loadTestimonials>>[number];

/** One client quote on its plate: the words, the face, the name and role. */
function QuoteCard({
  quote,
  faces,
  index
}: {
  quote: Testimonial;
  faces: MediaLookup;
  index: number;
}) {
  const role = [quote.role, quote.company].filter(Boolean).join(' · ');
  return (
    <figure className='contact__quote'>
      <blockquote className='m-text-6'>
        <p>“{quote.quote}”</p>
      </blockquote>
      <figcaption className='quotes__by'>
        <QuoteFace
          testimonial={quote}
          photo={quote.avatar_media_id ? faces[quote.avatar_media_id] : undefined}
          index={index}
        />
        <span>
          <span className='m-text-5 quotes__name'>{quote.author}</span>
          {role ? <span className='m-text-4 quotes__role'>{role}</span> : null}
        </span>
      </figcaption>
    </figure>
  );
}

/**
 * lead_form → Halyard's contact: the heading and lead, the long arrow across the section, then
 * the lead form (square fields, the lead server action) beside the ways to reach us from site
 * settings: the email in the display serif, the phone, the address, and the client quotes the
 * editor chose: one stays put, two or more take turns (the shared carousel, which holds on hover
 * and focus and stays still for reduced motion). A pink bit drifts by.
 */
export async function Contact({
  data,
  headingId,
  contact
}: {
  data: LeadFormBlock;
  headingId: string;
  contact: SiteContact;
}) {
  const email = contact.emails.sales;
  const emailLink = mailtoLink(email);
  const phone = contact.phones[0] ?? null;
  const phoneLink = telLink(phone);
  const showDetails =
    data.showContact &&
    Boolean((email && emailLink) || (phone && phoneLink) || contact.addressText);
  // An empty list means no quotes here (loadTestimonials would return every one).
  const quotes = data.testimonialIds.length ? await loadTestimonials(data.testimonialIds) : [];
  const faces = quotes.length ? await loadMediaMany(quotes.map((q) => q.avatar_media_id)) : {};
  const details = showDetails ? (
    <address className='contact__details'>
      {email && emailLink ? (
        <p className='m-text-5'>
          <SmartLink href={null} link={emailLink} className='m-link'>
            {email}
          </SmartLink>
        </p>
      ) : null}
      {phone && phoneLink ? (
        <p className='m-text-6'>
          <SmartLink href={null} link={phoneLink} className='m-link'>
            {phone}
          </SmartLink>
        </p>
      ) : null}
      {contact.addressText ? <p className='m-text'>{contact.addressText}</p> : null}
    </address>
  ) : null;

  return (
    <section className='hx-contact' data-8b-section='contact' aria-labelledby={headingId}>
      <div className='contact__head'>
        <SplitLines
          id={headingId}
          className='m-text-2'
          text={data.heading}
          {...headingProps(data, 'h2')}
        />
        {data.intro ? <p className='m-text-6 contact__lead'>{data.intro}</p> : null}
      </div>
      <div className='contact__line'>
        <Arrow flow className='contact__arrow' />
      </div>
      <div className='contact__grid'>
        <LeadForm submitLabel={data.submitLabel} successMessage={data.successMessage} />
        {quotes.length ? (
          <div className='contact__side'>
            {details}
            {quotes.length === 1 ? (
              <QuoteCard quote={quotes[0]!} faces={faces} index={0} />
            ) : (
              <Carousel
                label={uiText.clientQuotes}
                className='contact__quotes'
                // A whole quote at a time: longer to read than a card.
                interval={8000}
                slides={quotes.map((quote, index) => (
                  <QuoteCard key={quote.id} quote={quote} faces={faces} index={index} />
                ))}
              />
            )}
          </div>
        ) : (
          details
        )}
      </div>
      <Bit
        className='contact__bit'
        paper='pink'
        drift
        style={
          {
            '--drift-translate-y-from': '90px',
            '--drift-translate-y-to': '-90px',
            '--drift-rotate-from': '-8deg',
            '--drift-rotate-to': '8deg'
          } as CSSProperties
        }
      />
    </section>
  );
}
