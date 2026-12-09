import type { CSSProperties } from 'react';
import Image from 'next/image';
import type { TechStackBlock } from '@ephoenix/content';
import type { MediaLookup } from '@/lib/media';
import { HxHead } from './head';
import { Tabs } from './tabs';

const two = (n: number) => String(n).padStart(2, '0');

/**
 * tech_stack → the section head, then a tab per group (its icon or number, its name and how many
 * tools it holds) over a panel: the group's number set large in outline, its name and summary on
 * the left, its tools as chips on the right. The tabs are the shared ARIA tabs (tabs.tsx): every
 * panel is in the page, and without JavaScript they show one under another. Under data-8b-live
 * the chips come in one after another when a panel opens (tech-stack.css).
 */
export function TechStack({
  data,
  headingId,
  media
}: {
  data: TechStackBlock;
  headingId: string;
  media: MediaLookup;
}) {
  return (
    <section className='hx-techstack' data-8b-section='tech_stack' aria-labelledby={headingId}>
      <HxHead
        id={headingId}
        heading={data.heading}
        eyebrow={data.eyebrow}
        lead={data.intro}
        choice={data}
      />
      <Tabs
        label={data.heading}
        className='techstack__tabs'
        items={data.groups.map((group, index) => {
          const icon = group.icon ? media[group.icon] : undefined;
          return {
            tab: (
              <span className='techstack__tab'>
                {icon ? (
                  <Image
                    className='techstack__icon'
                    src={icon.src}
                    alt=''
                    width={icon.width}
                    height={icon.height}
                    sizes='28px'
                  />
                ) : (
                  <span className='techstack__num' aria-hidden='true'>
                    {two(index + 1)}
                  </span>
                )}
                <span>{group.name}</span>
                <span className='techstack__count' aria-hidden='true'>
                  {group.tools.length}
                </span>
              </span>
            ),
            panel: (
              <div className='techstack__panel'>
                <div className='techstack__copy'>
                  <span className='techstack__big' aria-hidden='true'>
                    {two(index + 1)}
                  </span>
                  <p className='m-text-5 techstack__title'>{group.name}</p>
                  {group.summary ? (
                    <p className='m-text-6 techstack__summary'>{group.summary}</p>
                  ) : null}
                </div>
                <ul className='techstack__chips'>
                  {group.tools.map((tool, i) => (
                    <li key={i} className='techstack__chip' style={{ '--c': i } as CSSProperties}>
                      {tool}
                    </li>
                  ))}
                </ul>
              </div>
            )
          };
        })}
      />
    </section>
  );
}
