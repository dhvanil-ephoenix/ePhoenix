'use client';

import type { HeadingTag } from '@ephoenix/content';
import {
  createElement,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode
} from 'react';
import { LIVE_ATTRIBUTE, groupLines } from '@/lib/motion';

type Tag = HeadingTag;

interface SplitLinesProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  as?: Tag;
  text: string;
  /** The motion that reveals the lines (Halyard's headings and wordmark use "strip"). */
  motion?: string;
}

/**
 * Text that Halyard reveals line by line (data-8b-motion="strip", data-8b-split="lines").
 *
 * Halyard's kit splits the DOM in place; here React renders the split itself, so it never meets
 * markup it did not create: the server sends plain text, then (only under data-8b-live) the words
 * render as spans, their tops are measured once fonts are ready, and the words regroup into
 * .line > .line__in rows with --i per line and --n for the count. A width change measures again.
 * Without motion the element stays plain text.
 */
export function SplitLines({
  as = 'h2',
  text,
  motion = 'strip',
  className,
  style,
  ...rest
}: SplitLinesProps) {
  // The rendered element, held in state (a callback ref), so the effects run once it exists.
  const [element, setElement] = useState<HTMLElement | null>(null);
  const words = text.split(/\s+/).filter(Boolean);
  // null: plain text; 'measure': words as spans to be measured; number[][]: the lines.
  const [lines, setLines] = useState<number[][] | 'measure' | null>(null);
  const width = useRef(0);

  useLayoutEffect(() => {
    if (!element || !document.documentElement.hasAttribute(LIVE_ATTRIBUTE)) return;
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled) setLines('measure');
    });
    const observer = new ResizeObserver(() => {
      if (width.current && element.clientWidth !== width.current) setLines('measure');
    });
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [element]);

  useLayoutEffect(() => {
    if (lines !== 'measure' || !element) return;
    const spans = [...element.querySelectorAll<HTMLElement>(':scope > .w')];
    width.current = element.clientWidth;
    // Measuring layout and re-rendering before paint is what a layout effect is for (the lines
    // only exist once the words have been laid out).
    // oxlint-disable-next-line react/set-state-in-effect
    setLines(groupLines(spans.map((span) => span.getBoundingClientRect().top)));
  }, [lines, element]);

  const count = Array.isArray(lines) ? lines.length : undefined;
  const props = {
    ...rest,
    ref: setElement,
    className,
    'data-8b-motion': motion,
    'data-8b-split': 'lines',
    style: count === undefined ? style : ({ ...style, '--n': count } as CSSProperties)
  };

  const word = (index: number) => (
    <span key={index} className='w'>
      {words[index]}
      {index < words.length - 1 ? ' ' : null}
    </span>
  );

  let children: ReactNode = text;
  if (lines === 'measure') children = words.map((_, index) => word(index));
  else if (lines) {
    children = lines.map((indexes, line) => (
      <span key={line} className='line' style={{ '--i': line } as CSSProperties}>
        <span className='line__in'>{indexes.map(word)}</span>
      </span>
    ));
  }
  return createElement(as, props, children);
}
