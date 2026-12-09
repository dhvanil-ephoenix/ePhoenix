import type { QuoteBlock } from '@ephoenix/content';
import type { CSSProperties } from 'react';
import { Bit } from './art';

const driftA = {
  '--drift-translate-y-from': '60px',
  '--drift-translate-y-to': '-60px'
} as CSSProperties;
const driftB = {
  '--drift-translate-y-from': '-40px',
  '--drift-translate-y-to': '40px',
  '--drift-rotate-from': '10deg',
  '--drift-rotate-to': '-8deg'
} as CSSProperties;

/**
 * quote → a statement in Halyard's field-notes voice: the words in the display serif (40px at
 * most) with two loose paper bits drifting beside them, the attribution as an UPPERCASE label.
 */
export function QuoteNote({ data }: { data: QuoteBlock }) {
  return (
    <section className='hx-quote' data-8b-section='quote'>
      <figure className='quote__figure'>
        <Bit drift className='quote__bit quote__bit--a' style={driftA} />
        <Bit drift paper='ink' className='quote__bit quote__bit--b' style={driftB} />
        <blockquote className='quote__text'>
          <p>“{data.quote}”</p>
        </blockquote>
        {data.attribution ? (
          <figcaption className='m-text-4 quote__by'>{data.attribution}</figcaption>
        ) : null}
      </figure>
    </section>
  );
}
