import type { CustomBlock } from '@ephoenix/content';
import Image from 'next/image';
import type { MediaLookup } from '@/lib/media';
import { CustomElementView } from './elements';

/**
 * A custom section (built in the admin from rows, columns and elements). On the site it is a
 * Halyard section like any other: the white or pale blue sheets come from the page's sheet
 * groups (components/blocks/sheets.ts); the navy and photo backgrounds draw their own sheet
 * here. Layout, spacing, width, alignment, visibility and entrance motion are data attributes
 * that styles/halyard/custom.css maps onto the theme. The first heading names the section.
 *
 * In draft preview, rows and elements carry data-edit-id so the admin can find them.
 */
export function CustomSection({
  data,
  media,
  headingId,
  sectionId,
  editable = false
}: {
  data: CustomBlock;
  media: MediaLookup;
  headingId: string;
  sectionId: string;
  /** Draft preview: mark the parts for the admin's click-to-select. */
  editable?: boolean;
}) {
  if (!data.rows.length) return null;
  const firstHeading = data.rows
    .flatMap((row) => row.columns.flatMap((column) => column.elements))
    .find((el) => el.type === 'heading' && el.tag !== 'p');
  const { style } = data;
  const dark = style.background === 'navy' || style.background === 'photo';
  const photo = style.background === 'photo' && style.photo ? media[style.photo] : undefined;

  const section = (
    <section
      className='hx-custom'
      data-8b-section='custom'
      data-spacing={style.spacing}
      data-width={style.width}
      data-align={style.align}
      data-dark={dark ? '' : undefined}
      data-edit-id={editable ? sectionId : undefined}
      aria-labelledby={firstHeading ? headingId : undefined}
    >
      {photo ? (
        <div className='custom__backdrop' aria-hidden='true'>
          <Image
            src={photo.src}
            alt=''
            fill
            sizes='100vw'
            className='custom__backdrop-img'
            loading='lazy'
          />
          <span className='custom__backdrop-shade' />
        </div>
      ) : null}
      <div className='custom__inner'>
        {data.rows.map((row) => (
          <div
            key={row.id}
            className='custom__row'
            data-layout={row.layout}
            data-gap={row.gap}
            data-valign={row.valign}
            data-phone-order={row.phoneOrder}
            data-edit-id={editable ? row.id : undefined}
          >
            {row.columns.map((column) => (
              <div key={column.id} className='custom__col'>
                {column.elements.map((el) => (
                  <div
                    key={el.id}
                    className='custom__el'
                    data-type={el.type}
                    data-align={el.align ?? undefined}
                    data-hide={el.hideOn ?? undefined}
                    data-motion={el.motion ?? 'fade'}
                    data-edit-id={editable ? el.id : undefined}
                  >
                    <CustomElementView
                      el={el}
                      media={media}
                      headingId={el === firstHeading ? headingId : undefined}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );

  // Navy and photo backgrounds bring their own sheet; the others sit on the page's sheets.
  return dark ? (
    <div className='hx-sheet' data-tone={style.background}>
      {section}
    </div>
  ) : (
    section
  );
}
