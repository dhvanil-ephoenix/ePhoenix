import { caseStudyPath } from '@/lib/catalog/paths';
import type { CaseStudy } from '@/lib/catalog/types';
import { loadMediaMany } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import { caseStudyPhotoId } from '../catalog/views';
import { ButtonLink, Shard } from './art';
import { Carousel } from './carousel';
import { HxHead } from './head';
import { PeekLayer } from './client-peek-layer';
import { SplitLines } from './split-lines';
import { headingProps, itemTagOf, type HeadingChoice } from '@/lib/heading';

/**
 * The small uppercase line of a strip (Halyard's date line): the case study's industry, short
 * enough for the narrow column (its first part before a "/" or ","); the duration facts are full
 * sentences and stay on the case study page.
 */
export const sessionWhen = (caseStudy: CaseStudy): string | null => {
  const industry = caseStudy.facts.industry?.split(/\s*[/,]\s*/)[0]?.trim();
  return industry || null;
};

/**
 * case studies → Halyard's sessions: the torn sheet, the heading and lead, then one paper strip
 * per case study (industry, the title, the summary and a pill to the case study), each swinging
 * into place from alternate sides as it rises. Hovering a strip (or focusing its pill) opens a
 * card that follows the pointer along it: the case study's photo in its own colours, its
 * industry, its title and a pill to it.
 */
export async function Sessions({
  heading,
  choice,
  intro,
  headingId,
  caseStudies
}: {
  heading: string | null;
  /** The editor's heading and item title tags and size (null: as designed). */
  choice?: HeadingChoice | null;
  intro?: string | null;
  headingId: string;
  caseStudies: readonly CaseStudy[];
}) {
  const photos = await loadMediaMany(caseStudies.map(caseStudyPhotoId));
  const ItemTitle = itemTagOf(choice);
  return (
    <section
      className='hx-sessions'
      data-8b-section='sessions'
      aria-labelledby={heading ? headingId : undefined}
    >
      <div className='sessions__sheet' aria-hidden='true' />
      <div className='sessions__head'>
        {heading ? (
          <SplitLines
            id={headingId}
            className='m-text-2'
            text={heading}
            {...headingProps(choice, 'h2')}
          />
        ) : null}
        {intro ? <p className='m-text-6 sessions__lead'>{intro}</p> : null}
      </div>
      <ol className='sessions__list' data-8b-items=':scope > li'>
        {caseStudies.map((caseStudy) => {
          const when = sessionWhen(caseStudy);
          return (
            <li key={caseStudy.id} className='sessions__strip' data-case={caseStudy.id}>
              <div className='sessions__when'>
                {when ? <p className='m-text-4'>{when}</p> : null}
              </div>
              <ItemTitle className='m-text-5 sessions__title'>{caseStudy.title}</ItemTitle>
              <p className='m-text sessions__copy'>{caseStudy.summary}</p>
              <ButtonLink href={caseStudyPath(caseStudy.slug)} variant='outline'>
                {uiText.halyard.readCaseStudy}
              </ButtonLink>
            </li>
          );
        })}
      </ol>
      <PeekLayer attr='case' follow>
        {caseStudies.map((caseStudy) => {
          const photoId = caseStudyPhotoId(caseStudy);
          const photo = photoId ? photos[photoId] : undefined;
          const when = sessionWhen(caseStudy);
          return (
            <div
              key={caseStudy.id}
              className='clientpeek__card casepeek__card'
              data-peek-for={caseStudy.id}
              role='group'
              aria-label={caseStudy.title}
              hidden
            >
              {photo ? (
                <Shard
                  image={photo}
                  alt=''
                  cut='b'
                  colour
                  sizes='320px'
                  className='casepeek__photo'
                />
              ) : null}
              {when ? <p className='m-text-4 casepeek__when'>{when}</p> : null}
              <p className='clientpeek__name'>{caseStudy.title}</p>
              <ButtonLink
                href={caseStudyPath(caseStudy.slug)}
                variant='outline'
                className='clientpeek__action'
              >
                {uiText.halyard.readCaseStudy}
              </ButtonLink>
            </div>
          );
        })}
      </PeekLayer>
    </section>
  );
}

/**
 * Case studies, carousel layout: a card per case study (its photo in its own colours, the
 * industry, the title, the summary and a pill to it), three in view on wide screens.
 */
export async function CaseCarousel({
  heading,
  choice,
  intro,
  headingId,
  caseStudies
}: {
  heading: string | null;
  choice?: HeadingChoice | null;
  intro?: string | null;
  headingId: string;
  caseStudies: readonly CaseStudy[];
}) {
  const photos = await loadMediaMany(caseStudies.map(caseStudyPhotoId));
  const ItemTitle = itemTagOf(choice);
  return (
    <section
      className='hx-cases'
      data-8b-section='cases'
      aria-labelledby={heading ? headingId : undefined}
    >
      <HxHead id={headingId} heading={heading} lead={intro} choice={choice} />
      <Carousel
        label={heading ?? uiText.catalog.caseStudies}
        className='cases__carousel'
        slides={caseStudies.map((caseStudy, index) => {
          const photoId = caseStudyPhotoId(caseStudy);
          const photo = photoId ? photos[photoId] : undefined;
          const when = sessionWhen(caseStudy);
          return (
            <article key={caseStudy.id} className='cases__card'>
              {photo ? (
                <Shard
                  image={photo}
                  alt=''
                  cut={index % 2 ? 'b' : 'none'}
                  colour
                  sizes='(max-width: 760px) 90vw, 30vw'
                  className='cases__photo'
                />
              ) : null}
              {when ? <p className='m-text-4 cases__when'>{when}</p> : null}
              <ItemTitle className='m-text-5 cases__title'>{caseStudy.title}</ItemTitle>
              <p className='m-text cases__copy'>{caseStudy.summary}</p>
              <ButtonLink href={caseStudyPath(caseStudy.slug)} variant='outline'>
                {uiText.halyard.readCaseStudy}
              </ButtonLink>
            </article>
          );
        })}
      />
    </section>
  );
}
