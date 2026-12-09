'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';

/** A jump glides to its section (instantly for reduced motion) and keeps the hash in the URL. */
function jump(event: MouseEvent<HTMLAnchorElement>, anchor: string) {
  const target = document.getElementById(anchor);
  if (!target || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
  event.preventDefault();
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  history.replaceState(history.state, '', `#${anchor}`);
}

export interface JumpLink {
  /** The section's anchor (its id on the page). */
  anchor: string;
  label: string;
}

/**
 * The page's jump-nav: a sticky list of links to the sections below that have a jump-nav label,
 * the one in view marked as current (aria-current) by a scroll-spy. Two layouts: a rail (a sticky
 * column beside the sections, PageSections lays it out) and a bar (a sticky row of chips under
 * the header, scrolled to keep the current chip in sight). Plain anchor links, so it works
 * without JavaScript; each section's scroll margin stops the jump below the header. A blog post
 * uses the rail for its contents (components/catalog/detail.tsx), linking its h2 headings.
 */
export function JumpNav({
  label,
  links,
  layout,
  cta
}: {
  label: string;
  links: readonly JumpLink[];
  layout: 'rail' | 'bar';
  cta?: { label: string; href: string } | null;
}) {
  const [current, setCurrent] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const targets = links
      .map((link) => document.getElementById(link.anchor))
      .filter((el): el is HTMLElement => el !== null);
    if (!targets.length || typeof IntersectionObserver === 'undefined') return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        // The first section, in page order, that crosses the band near the top of the screen.
        const first = targets.find((el) => visible.has(el.id));
        if (first) {
          setCurrent(first.id);
          return;
        }
        // None in the band (between two short targets, such as an article's headings): the last
        // one above it; back above the first, nothing is current.
        const line = window.innerHeight * 0.3;
        const above = targets.filter((el) => el.getBoundingClientRect().top < line).at(-1);
        setCurrent(above?.id ?? null);
      },
      { rootMargin: '-30% 0px -60% 0px' }
    );
    for (const target of targets) observer.observe(target);
    return () => observer.disconnect();
  }, [links]);

  // The bar keeps the current chip in sight (scrolling only itself, never the page).
  useEffect(() => {
    if (layout !== 'bar' || !current || !list.current) return;
    const chip = list.current.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(current)}"]`);
    if (!chip) return;
    const box = list.current;
    const left = chip.offsetLeft - box.offsetLeft;
    if (left < box.scrollLeft || left + chip.offsetWidth > box.scrollLeft + box.clientWidth) {
      box.scrollTo({ left: left - 16 });
    }
  }, [current, layout]);

  if (!links.length) return null;
  return (
    <nav className='hx-jumpnav' data-layout={layout} aria-label={label}>
      <p className='m-text-4 jumpnav__label' aria-hidden='true'>
        {label}
      </p>
      <ol ref={list} className='jumpnav__list'>
        {links.map((link) => (
          <li key={link.anchor}>
            <a
              href={`#${link.anchor}`}
              className='jumpnav__link'
              data-anchor={link.anchor}
              aria-current={current === link.anchor ? 'location' : undefined}
              onClick={(event) => jump(event, link.anchor)}
            >
              {link.label}
            </a>
          </li>
        ))}
      </ol>
      {cta ? (
        <a href={cta.href} className='m-btn-2 jumpnav__cta'>
          {cta.label}
        </a>
      ) : null}
    </nav>
  );
}
