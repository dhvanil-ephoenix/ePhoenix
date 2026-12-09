import { embedSource } from '@ephoenix/content';
import Image from 'next/image';
import { caseStudyPath } from '@/lib/catalog/paths';
import type { CaseStudy } from '@/lib/catalog/types';
import { loadClients } from '@/lib/collections';
import { itemTagOf, type HeadingChoice } from '@/lib/heading';
import { isVideo, loadMediaMany, type MediaImage } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import { caseStudyPhotoId } from '../catalog/views';
import { ButtonLink } from './art';
import { clientKey } from './client-peek-data';
import { HxHead } from './head';
import { ShowcaseRow, type ShowcaseCard } from './showcase-row';
import { VideoDialog } from './video-dialog';

function Logo({ logo, name }: { logo: MediaImage; name: string }) {
  return (
    <Image
      className='showcase__logo'
      src={logo.src}
      alt={name}
      width={logo.width}
      height={logo.height}
      sizes='160px'
    />
  );
}

/**
 * case studies, showcase layout: a row of cards where the open one widens to show its cover (or
 * its short muted clip, playing), its title, the client's logo, its summary, a link to the case
 * study and, when it has a video link, a button that plays the full video in a popup. The closed
 * cards show their dimmed cover and the client's logo (matched from the clients collection by
 * name), or the client's name. The behaviour is in showcase-row.tsx; the popup in video-dialog.tsx.
 */
export async function CaseShowcase({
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
  if (!caseStudies.length) return null;
  const [media, clients] = await Promise.all([
    loadMediaMany(caseStudies.flatMap((c) => [caseStudyPhotoId(c), c.video_media_id])),
    loadClients()
  ]);
  const wanted = new Set(caseStudies.map((c) => clientKey(c.client_name)).filter(Boolean));
  const matched = clients.filter((c) => wanted.has(clientKey(c.name)));
  const logos = await loadMediaMany(matched.map((c) => c.logo_media_id));
  const logoOf = new Map(
    matched.flatMap((c) => {
      const logo = logos[c.logo_media_id];
      return logo ? [[clientKey(c.name), logo] as const] : [];
    })
  );
  const Title = itemTagOf(choice);

  const cards: ShowcaseCard[] = caseStudies.map((caseStudy, index) => {
    const photoId = caseStudyPhotoId(caseStudy);
    const cover = photoId ? media[photoId] : undefined;
    const clipMedia = caseStudy.video_media_id ? media[caseStudy.video_media_id] : undefined;
    const clip = clipMedia && isVideo(clipMedia) ? clipMedia : null;
    const client = caseStudy.client_name;
    const logo = client ? logoOf.get(clientKey(client)) : undefined;
    const player = caseStudy.video_url ? embedSource(caseStudy.video_url, 'video') : null;
    return {
      key: caseStudy.id,
      title: caseStudy.title,
      peek: logo ? (
        <Logo logo={logo} name='' />
      ) : (
        <span className='m-text-4 showcase__name'>{client ?? caseStudy.title}</span>
      ),
      cover:
        cover && !isVideo(cover) ? (
          <Image
            className='showcase__cover'
            src={cover.src}
            alt=''
            fill
            sizes='(max-width: 900px) 84vw, 70vw'
            loading={index === 0 ? 'eager' : 'lazy'}
          />
        ) : null,
      clip: clip ? { src: clip.src, type: clip.mime ?? 'video/mp4' } : null,
      content: (
        <>
          {logo && client ? <Logo logo={logo} name={client} /> : null}
          <Title className='m-text-5 showcase__title'>{caseStudy.title}</Title>
          <p className='m-text showcase__summary'>{caseStudy.summary}</p>
          <div className='showcase__actions'>
            <ButtonLink href={caseStudyPath(caseStudy.slug)}>
              {uiText.halyard.readCaseStudy}
            </ButtonLink>
            {player ? (
              <VideoDialog
                src={player}
                title={caseStudy.title}
                className='m-btn-2 showcase__watch'
              />
            ) : null}
          </div>
        </>
      )
    };
  });

  return (
    <section
      className='hx-showcase'
      data-8b-section='showcase'
      aria-labelledby={heading ? headingId : undefined}
    >
      <HxHead id={headingId} heading={heading} lead={intro} choice={choice} />
      <ShowcaseRow cards={cards} />
    </section>
  );
}
