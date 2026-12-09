import type { LogoWallBlock } from '@ephoenix/content';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import { loadCaseStudies } from '@/lib/catalog/loaders';
import { loadClients, loadTestimonials } from '@/lib/collections';
import { loadMediaMany } from '@/lib/media';
import { SmartLink } from '../smart-link';
import { ButtonLink } from './art';
import { clientPeeks, type ClientPeek } from './client-peek-data';
import { ClientPeekLayer } from './client-peek-layer';
import { HxHead } from './head';
import { headingProps } from '@/lib/heading';

/** The clients of a logo block, with their logos and hover cards. */
async function loadClientWall(ids: readonly string[]) {
  const clients = await loadClients(ids);
  if (!clients.length) return null;
  const [media, testimonials, caseStudies] = await Promise.all([
    loadMediaMany(clients.map((client) => client.logo_media_id)),
    loadTestimonials(),
    loadCaseStudies()
  ]);
  return { clients, media, peeks: clientPeeks(clients, testimonials, caseStudies, media) };
}

/** The hover cards of a logo section, rendered once (hidden) in its floating layer. */
function PeekCards({ peeks }: { peeks: readonly ClientPeek[] }) {
  return (
    <ClientPeekLayer>
      {peeks.map((peek) => (
        <div
          key={peek.id}
          className='clientpeek__card'
          data-peek-for={peek.id}
          role='group'
          aria-label={peek.name}
          hidden
        >
          {peek.logo ? (
            <Image
              className='clientpeek__logo'
              src={peek.logo.src}
              alt=''
              width={peek.logo.width}
              height={peek.logo.height}
              sizes='12rem'
            />
          ) : null}
          <p className='clientpeek__name'>{peek.name}</p>
          {peek.quote ? (
            <blockquote className='clientpeek__quote'>
              <p>“{peek.quote}”</p>
              {peek.quoteBy ? <footer className='m-text-4'>{peek.quoteBy}</footer> : null}
            </blockquote>
          ) : null}
          {peek.action ? (
            <ButtonLink href={peek.action.href} variant='outline' className='clientpeek__action'>
              {peek.action.label}
            </ButtonLink>
          ) : null}
        </div>
      ))}
    </ClientPeekLayer>
  );
}

/**
 * logo_wall → a thin client band in Halyard's language (Halyard has no logo section): the heading
 * as a small uppercase label, and the logos on plates, greyscale, moving as a
 * seamless marquee (the row twice; the copy is hidden from assistive tech and holds no links).
 * With reduced motion the logos wrap, still. Hovering a logo opens its card (name, a line from
 * its testimonial, a button to its case study or website) and pauses the band.
 */
export async function Clients({ data, headingId }: { data: LogoWallBlock; headingId: string }) {
  const wall = await loadClientWall(data.clientIds);
  if (!wall) return null;
  const { clients, media, peeks } = wall;

  const row = (copy: boolean) => (
    <ul className='clients__row' aria-hidden={copy || undefined}>
      {clients.map((client) => {
        const logo = media[client.logo_media_id];
        const content = logo ? (
          <Image
            src={logo.src}
            alt={copy ? '' : client.name}
            width={logo.width}
            height={logo.height}
            sizes='10rem'
          />
        ) : (
          <span className='m-text-4'>{client.name}</span>
        );
        return (
          <li key={client.id} className='clients__plate' data-client={client.id}>
            {client.url && !copy ? <SmartLink href={client.url}>{content}</SmartLink> : content}
          </li>
        );
      })}
    </ul>
  );

  const { as: Title, ...size } = headingProps(data, 'h2');
  return (
    <section
      className='hx-clients'
      data-8b-section='clients'
      aria-labelledby={data.heading ? headingId : undefined}
    >
      {data.heading ? (
        <Title id={headingId} className='m-text-4 clients__title' {...size}>
          {data.heading}
        </Title>
      ) : null}
      <div className='clients__lane' style={{ '--clients-count': clients.length } as CSSProperties}>
        <div className='clients__track'>
          {row(false)}
          {row(true)}
        </div>
      </div>
      <PeekCards peeks={peeks} />
    </section>
  );
}

/**
 * logo_wall away from the home page (the clients page, where the logos are the content): every
 * logo on a Halyard plate in a still grid under the section head, linked when the client has a
 * URL, with the same hover cards. The home page keeps the moving band.
 */
export async function ClientGrid({
  data,
  headingId,
  captioned = false
}: {
  data: LogoWallBlock;
  headingId: string;
  /** Each plate carries the client's name under its logo (the captioned layout). */
  captioned?: boolean;
}) {
  const wall = await loadClientWall(data.clientIds);
  if (!wall) return null;
  const { clients, media, peeks } = wall;
  return (
    <section
      className='hx-clientgrid'
      data-8b-section='client-grid'
      data-captioned={captioned ? '' : undefined}
      aria-labelledby={data.heading ? headingId : undefined}
    >
      <HxHead id={headingId} heading={data.heading} choice={data} />
      <ul className='clientgrid__list' data-8b-items=':scope > li'>
        {clients.map((client) => {
          const logo = media[client.logo_media_id];
          const image = logo ? (
            <Image
              src={logo.src}
              alt={captioned ? '' : client.name}
              width={logo.width}
              height={logo.height}
              sizes='12rem'
            />
          ) : null;
          const content =
            image && captioned ? (
              <>
                {image}
                <span className='m-text-4 clientgrid__name'>{client.name}</span>
              </>
            ) : (
              (image ?? <span className='m-text-4'>{client.name}</span>)
            );
          return (
            <li key={client.id} className='clientgrid__plate' data-client={client.id}>
              {client.url ? <SmartLink href={client.url}>{content}</SmartLink> : content}
            </li>
          );
        })}
      </ul>
      <PeekCards peeks={peeks} />
    </section>
  );
}
