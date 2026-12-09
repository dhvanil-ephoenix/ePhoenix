import type { CSSProperties } from 'react';
import type { OfficesBlock } from '@ephoenix/content';
import { itemTagOf } from '@/lib/heading';
import { uiText } from '@/lib/ui-text';
import { WORLD_DOT, WORLD_DOTS, WORLD_HEIGHT, WORLD_WIDTH, worldPoint } from '@/lib/world-dots';
import { HxHead } from './head';
import { OfficeMap } from './office-map';

/** A phone number as a tel: link (digits and a leading +). */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/**
 * offices → the section head, a dotted world map (lib/world-dots.ts) with a pin per office that
 * has a position, and a card per office under it: its kind, city, country, address, phone and
 * email. The map is decorative (the cards hold everything it shows); hovering or focusing a card
 * lifts its pin and names it, and hovering a pin marks its card (office-map.tsx). Under
 * data-8b-live each pin sends out a slow ring. With no positions at all the map is left out.
 */
export function Offices({ data, headingId }: { data: OfficesBlock; headingId: string }) {
  const City = itemTagOf(data);
  const pins = data.offices.flatMap((office, index) =>
    office.lat !== null && office.lng !== null
      ? [{ index, office, at: worldPoint(office.lat, office.lng) }]
      : []
  );
  return (
    <section className='hx-offices' data-8b-section='offices' aria-labelledby={headingId}>
      <HxHead
        id={headingId}
        heading={data.heading}
        eyebrow={data.eyebrow}
        lead={data.intro}
        choice={data}
      />
      <OfficeMap>
        {pins.length ? (
          <div className='offices__map' aria-hidden='true'>
            <svg
              className='offices__land'
              viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
              focusable='false'
            >
              <path d={WORLD_DOTS} strokeWidth={WORLD_DOT} />
            </svg>
            {pins.map(({ index, office, at }) => (
              <span
                key={index}
                className='offices__pin'
                data-office={index}
                data-kind={office.kind}
                style={{ left: `${at.x}%`, top: `${at.y}%`, '--p': index } as CSSProperties}
              >
                <span className='offices__label'>{office.city}</span>
              </span>
            ))}
          </div>
        ) : null}
        <ul className='offices__list'>
          {data.offices.map((office, index) => (
            <li key={index} className='offices__card' data-office={index} data-kind={office.kind}>
              <p className='m-text-4 offices__kind'>{uiText.offices.kinds[office.kind]}</p>
              <City className='m-text-5 offices__city'>{office.city}</City>
              <p className='m-text offices__country'>{office.country}</p>
              {office.address ? <p className='m-text offices__address'>{office.address}</p> : null}
              {office.phone || office.email ? (
                <p className='m-text offices__contact'>
                  {office.phone ? <a href={telHref(office.phone)}>{office.phone}</a> : null}
                  {office.email ? <a href={`mailto:${office.email}`}>{office.email}</a> : null}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </OfficeMap>
    </section>
  );
}
