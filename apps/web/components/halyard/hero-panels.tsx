import type { HeroBlock } from '@ephoenix/content';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { headingProps } from '@/lib/heading';
import type { MediaImage, MediaLookup } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import { ButtonLink } from './art';
import { PanelsRow, type Panel } from './panels-row';

const position = (focal: { x: number; y: number } | null) =>
  focal ? `${focal.x}% ${focal.y}%` : '50% 50%';

function Photo({ image, priority }: { image: MediaImage; priority: boolean }) {
  return (
    <Image
      className='panels__img'
      src={image.src}
      alt=''
      fill
      sizes='(max-width: 960px) 100vw, 80vw'
      preload={priority}
      loading={priority ? 'eager' : 'lazy'}
      // The open panel's photo first; the others (visible bars on a phone) after it.
      fetchPriority={priority ? 'high' : 'low'}
    />
  );
}

/*
  Run as the page is read, right after the row and before its first paint: the tallest panel's
  words set the row's height (--panels-fit, hero-panels.css) at once, instead of the row growing
  when the page's script arrives, which is a layout shift on a slow phone. It adds a style rule
  and leaves the row itself as sent, so hydration finds it unchanged; panels-row.tsx keeps the
  value up to date afterwards (fonts, resizing).
*/
const FIT_ROW = `(function(){var row=document.currentScript&&document.currentScript.previousElementSibling;if(!row)return;var tallest=0;row.querySelectorAll('.panels__content').forEach(function(words){tallest=Math.max(tallest,words.offsetHeight)});var rule=document.createElement('style');rule.textContent='.hx-panels .panels{--panels-fit:'+Math.ceil(tallest)+'px}';document.head.appendChild(rule)})()`;

/**
 * hero, photo-panels layout → the first screen as a row of photo panels (panels-row.tsx): the
 * hero's own headline, line and buttons are the first panel, its slides the next ones, each with
 * its photo, headline, text and button. The hero's headline stays the page's only h1 (when it is
 * the first block); the other panels' headlines are one level below. The first photo is the
 * LCP; the fixed header reads light over the panels.
 */
export function HeroPanels({
  data,
  media,
  headingId,
  isFirst
}: {
  data: HeroBlock;
  media: MediaLookup;
  headingId: string;
  isFirst: boolean;
}) {
  const { as: Heading, ...size } = headingProps(data, isFirst ? 'h1' : 'h2');
  const SlideHeading = isFirst ? 'h2' : 'h3';
  const own = media[data.image];
  const actions = (links: ({ label: string; href: string } | null)[]): ReactNode => {
    const shown = links.filter((link) => link !== null);
    return shown.length ? (
      <div className='panels__actions'>
        {shown.map((link, index) => (
          <ButtonLink key={link.href} href={link.href} variant={index ? 'outline' : 'solid'}>
            {link.label}
          </ButtonLink>
        ))}
      </div>
    ) : null;
  };
  const panels: Panel[] = [
    {
      key: 'hero',
      label: data.eyebrow ?? uiText.heroPanels.first,
      focal: position(data.focal),
      photo: own ? <Photo image={own} priority={isFirst} /> : null,
      content: (
        <>
          <Heading id={headingId} className='panels__title' {...size}>
            {data.headline}
          </Heading>
          {data.subline ? <p className='m-text-6 panels__lead'>{data.subline}</p> : null}
          {actions([data.primaryCta, data.secondaryCta])}
        </>
      )
    },
    ...data.slides.map((slide, index) => {
      const image = media[slide.image];
      return {
        key: `slide-${index}`,
        label: slide.label,
        focal: position(slide.focal),
        photo: image ? <Photo image={image} priority={false} /> : null,
        content: (
          <>
            <SlideHeading className='panels__title'>{slide.headline}</SlideHeading>
            {slide.text ? <p className='m-text-6 panels__lead'>{slide.text}</p> : null}
            {actions([slide.link])}
          </>
        )
      };
    })
  ];
  return (
    <section className='hx-panels' data-8b-section='hero-panels' aria-labelledby={headingId}>
      <PanelsRow panels={panels} />
      <script dangerouslySetInnerHTML={{ __html: FIT_ROW }} />
    </section>
  );
}
