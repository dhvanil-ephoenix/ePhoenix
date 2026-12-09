import type { CSSProperties } from 'react';
import type { FaqBlock } from '@ephoenix/content';
import { loadFaqs } from '@/lib/collections';
import { uiText } from '@/lib/ui-text';
import { PlainParagraphs } from '../rich-text';
import { Bit } from './art';
import { SplitLines } from './split-lines';
import { headingProps } from '@/lib/heading';

/**
 * faq → Halyard's FAQ: the heading with its thin uppercase stack (and the intro, when there is
 * one) beside the questions, each a native <details> under a 1px rule with the round arrow
 * toggle; two loose paper bits drift with the scroll.
 */
export async function Faq({ data, headingId }: { data: FaqBlock; headingId: string }) {
  const faqs = await loadFaqs(data.faqIds);
  if (!faqs.length) return null;
  const stack = uiText.halyard.faqStack(faqs.length);
  return (
    <section
      className='hx-faq'
      data-8b-section='faq'
      aria-labelledby={data.heading ? headingId : undefined}
    >
      <div className='faq__head'>
        {data.heading ? (
          <SplitLines
            id={headingId}
            className='m-text-2'
            text={data.heading}
            {...headingProps(data, 'h2')}
          />
        ) : null}
        <p className='m-text-3 faq__stack' aria-hidden='true'>
          {stack.map((word, index) => (
            <span key={word}>
              {word}
              {index < stack.length - 1 ? <br /> : null}
            </span>
          ))}
        </p>
        {data.intro ? <p className='m-text faq__intro'>{data.intro}</p> : null}
      </div>
      <div className='faq__list' data-8b-items=':scope > .faq__item'>
        {faqs.map((faq) => (
          <div key={faq.id} className='faq__item'>
            <span className='m-rule' data-8b-motion='rule' aria-hidden='true' data-8b-enter='94%' />
            {/* One open at a time: details that share a name close each other. */}
            <details name={`${headingId}-faq`}>
              <summary className='faq__q'>
                <span className='m-text-5'>{faq.question}</span>
                <span className='faq__icon' aria-hidden='true'>
                  <svg viewBox='0 0 16 16'>
                    <path d='M1 8h12M9 3.5 13.5 8 9 12.5' />
                  </svg>
                </span>
              </summary>
              <div className='faq__a'>
                <PlainParagraphs text={faq.answer} className='m-text' />
              </div>
            </details>
          </div>
        ))}
      </div>
      <Bit
        className='faq__bit'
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
      <Bit
        className='faq__bit'
        paper='ink'
        drift
        style={
          {
            '--drift-translate-y-from': '144px',
            '--drift-translate-y-to': '-144px',
            '--drift-rotate-from': '-12.8deg',
            '--drift-rotate-to': '12.8deg'
          } as CSSProperties
        }
      />
    </section>
  );
}
