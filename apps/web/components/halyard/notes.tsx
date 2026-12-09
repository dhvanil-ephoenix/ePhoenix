import type { TextMediaBlock } from '@ephoenix/content';
import type { MediaLookup } from '@/lib/media';
import { RichText } from '../rich-text';
import { Shard } from './art';
import { headingProps } from '@/lib/heading';

/**
 * text_media → a note in Halyard's ledger: a 1px rule, the heading in the display serif on the
 * left (four of twelve columns), the text on the right at a reading measure and, when there is a
 * photo, a torn shard on its side. Consecutive notes join (their gaps collapse to the rule), so a
 * chain of them, such as a case study, reads as one ruled document.
 */
export function Notes({
  data,
  headingId,
  media
}: {
  data: TextMediaBlock;
  headingId: string;
  media: MediaLookup;
}) {
  const image = data.image ? media[data.image] : undefined;
  const { as: Title, ...size } = headingProps(data, 'h2');
  return (
    <section className='hx-notes' data-8b-section='notes' aria-labelledby={headingId}>
      <div className='notes__row'>
        <span className='m-rule' data-8b-motion='rule' aria-hidden='true' data-8b-enter='94%' />
        <Title id={headingId} className='m-text-5 notes__title' {...size}>
          {data.heading}
        </Title>
        <div className={image ? `notes__body notes__body--${data.imageSide}` : 'notes__body'}>
          <RichText value={data.body} className='notes__text' />
          {image ? (
            <Shard
              image={image}
              cut={data.imageSide === 'left' ? 'c' : 'a'}
              sizes='(max-width: 760px) 100vw, 30vw'
              className='notes__photo'
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}
