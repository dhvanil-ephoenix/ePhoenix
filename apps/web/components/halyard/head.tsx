import { SplitLines } from './split-lines';
import { headingProps, type HeadingChoice } from '@/lib/heading';

/**
 * A section head in Halyard's pattern, for the sections Halyard has no original for: the
 * UPPERCASE eyebrow and the display heading (revealed line by line) on the left, the lead in
 * Geist 300 on the right. Without a lead the heading runs the full row.
 */
export function HxHead({
  id,
  heading,
  eyebrow,
  lead,
  choice
}: {
  id: string;
  heading: string | null | undefined;
  eyebrow?: string | null;
  lead?: string | null;
  /** The editor's heading tag and size (null: an h2 as designed). */
  choice?: HeadingChoice | null;
}) {
  if (!heading && !eyebrow && !lead) return null;
  return (
    <div className='hx-head'>
      <div className='hx-head__title'>
        {eyebrow ? <p className='m-text-4 hx-head__eyebrow'>{eyebrow}</p> : null}
        {heading ? (
          <SplitLines id={id} className='m-text-2' text={heading} {...headingProps(choice, 'h2')} />
        ) : null}
      </div>
      {lead ? <p className='m-text-6 hx-head__lead'>{lead}</p> : null}
    </div>
  );
}

/**
 * The title of a page without a hero (the legal pages): the h1 in the inner-page title size
 * (64px at most) over a 1px rule.
 */
export function HxPageTitle({ title }: { title: string }) {
  return (
    <section className='hx-pagetitle' data-8b-section='page-title' aria-labelledby='page-title'>
      <h1 id='page-title' className='hx-pagetitle__h1'>
        {title}
      </h1>
      <span className='m-rule' data-8b-motion='rule' aria-hidden='true' />
    </section>
  );
}
