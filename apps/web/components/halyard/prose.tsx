import {
  layoutOf,
  type CardsBlock,
  type HighlightsBlock,
  type RichTextBlock
} from '@ephoenix/content';
import { numberWord } from '@/lib/ui-text';
import { RichText } from '../rich-text';
import { IndexList } from './index-list';
import { Signals } from './signals';

/** rich_text → long-form text in Halyard's editorial type, held to a reading measure. */
export function RichTextSection({ data }: { data: RichTextBlock }) {
  return (
    <section className='hx-richtext' data-8b-section='rich-text'>
      <RichText value={data.body} />
    </section>
  );
}

/**
 * highlights → Halyard's signals: one numbered item per highlight, linked when it has a link. The
 * columns layout (Design) sets them as the numbered index instead, up to four to a row.
 */
export function Highlights({ data, headingId }: { data: HighlightsBlock; headingId: string }) {
  if (!data.items.length) return null;
  if (layoutOf('highlights', data) === 'columns') {
    const cards: CardsBlock = {
      ...data,
      eyebrow: null,
      heading: data.heading,
      intro: data.intro,
      variant: 'capability',
      columns: Math.min(Math.max(data.items.length, 2), 4) as CardsBlock['columns'],
      items: data.items.map((item) => ({
        title: item.title,
        text: item.text,
        href: item.href,
        image: null,
        before: null
      })),
      design: null
    };
    return <IndexList data={cards} headingId={headingId} media={{}} />;
  }
  return (
    <Signals
      heading={data.heading}
      choice={data}
      intro={data.intro}
      headingId={headingId}
      stack={[numberWord(data.items.length), 'highlights']}
      items={data.items.map((item, index) => ({
        key: String(index),
        title: item.title,
        label: String(index + 1).padStart(2, '0'),
        copy: item.text && item.text.trim() !== item.title.trim() ? item.text : null,
        href: item.href
      }))}
    />
  );
}
