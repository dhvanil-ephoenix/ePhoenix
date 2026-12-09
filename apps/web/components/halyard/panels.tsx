import {
  layoutOf,
  type AccordionBlock,
  type ComparisonBlock,
  type TabsBlock
} from '@ephoenix/content';
import type { MediaLookup } from '@/lib/media';
import { RichText } from '../rich-text';
import { Shard, shardCut } from './art';
import { HxHead } from './head';
import { DiscloseIcon } from './index-list';
import { StackedCards } from './stacked-cards';
import { Tabs } from './tabs';
import { itemTagOf } from '@/lib/heading';

/**
 * tabs → the section head, then tabs that each show a panel: its title in the display serif, its
 * text and, when it has one, a torn photo beside it. Tabs on the left (vertical, like an index
 * column) or on top; on phones the tabs are a sideways row. Every panel is in the page. The
 * stacked cards layout shows every item as its own card instead (stacked-cards.tsx).
 */
export function TabsSection({
  data,
  headingId,
  media
}: {
  data: TabsBlock;
  headingId: string;
  media: MediaLookup;
}) {
  const layout = layoutOf('tabs', data);
  if (layout === 'stack') return <StackedCards data={data} headingId={headingId} media={media} />;
  const ItemTitle = itemTagOf(data);
  return (
    <section className='hx-tabsblock' data-8b-section='tabs' aria-labelledby={headingId}>
      <HxHead
        id={headingId}
        heading={data.heading}
        eyebrow={data.eyebrow}
        lead={data.intro}
        choice={data}
      />
      <Tabs
        label={data.heading}
        orientation={layout}
        items={data.items.map((item, index) => {
          const image = item.image ? media[item.image] : undefined;
          return {
            tab: item.label,
            panel: (
              <div
                className={image ? 'tabsblock__panel tabsblock__panel--media' : 'tabsblock__panel'}
              >
                <div className='tabsblock__copy'>
                  {item.title ? (
                    <ItemTitle className='m-text-5 tabsblock__title'>{item.title}</ItemTitle>
                  ) : null}
                  <RichText value={item.body} />
                </div>
                {image ? (
                  <Shard
                    image={image}
                    cut={shardCut(index)}
                    sizes='(max-width: 760px) 100vw, 30vw'
                    className='tabsblock__photo'
                  />
                ) : null}
              </div>
            )
          };
        })}
      />
    </section>
  );
}

/**
 * accordion → titles under 1px rules that open, with the round arrow, to show their text (native
 * details, as the FAQ). Split: the head and an optional photo on the left, the list on the right;
 * stacked: the head above the list.
 */
export function AccordionSection({
  data,
  headingId,
  media
}: {
  data: AccordionBlock;
  headingId: string;
  media: MediaLookup;
}) {
  const image = data.image ? media[data.image] : undefined;
  const layout = layoutOf('accordion', data);
  return (
    <section
      className='hx-accordion'
      data-8b-section='accordion'
      data-layout={layout}
      aria-labelledby={headingId}
    >
      <div className='accordion__head'>
        <HxHead
          id={headingId}
          heading={data.heading}
          eyebrow={data.eyebrow}
          lead={data.intro}
          choice={data}
        />
        {image ? (
          <Shard
            image={image}
            cut='b'
            sizes='(max-width: 760px) 100vw, 36vw'
            className='accordion__photo'
          />
        ) : null}
      </div>
      <div className='accordion__list'>
        {data.items.map((item, index) => (
          // One open at a time: details that share a name close each other (the browser does it).
          <details
            key={index}
            name={`${headingId}-items`}
            className='m-disclose'
            open={data.firstOpen && index === 0}
          >
            <summary className='m-disclose__summary'>
              <span className='m-text-5'>{item.title}</span>
              <DiscloseIcon />
            </summary>
            <RichText value={item.body} className='m-disclose__body' />
          </details>
        ))}
      </div>
    </section>
  );
}

/**
 * comparison → a real table: the options as columns (the stand-out one tinted and marked), a
 * label per row, dashed rules between rows. On phones each row becomes a card that names each
 * option beside its cell.
 */
export function ComparisonSection({
  data,
  headingId
}: {
  data: ComparisonBlock;
  headingId: string;
}) {
  const columns: { key: 'a' | 'b' | 'c'; label: string }[] = [
    { key: 'a', label: data.columnA },
    { key: 'b', label: data.columnB },
    ...(data.columnC ? [{ key: 'c' as const, label: data.columnC }] : [])
  ];
  return (
    <section className='hx-compare' data-8b-section='comparison' aria-labelledby={headingId}>
      <HxHead
        id={headingId}
        heading={data.heading}
        eyebrow={data.eyebrow}
        lead={data.intro}
        choice={data}
      />
      <div className='compare__frame'>
        <table className='compare__table' data-cols={columns.length}>
          <thead>
            <tr>
              <th scope='col'>
                <span className='visually-hidden'>{data.heading}</span>
              </th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope='col'
                  className='m-text-4'
                  data-highlight={data.highlight === column.key ? '' : undefined}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, index) => (
              <tr key={index}>
                <th scope='row' className='m-text-5'>
                  {row.label}
                </th>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className='m-text'
                    data-label={column.label}
                    data-highlight={data.highlight === column.key ? '' : undefined}
                  >
                    {row[column.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
