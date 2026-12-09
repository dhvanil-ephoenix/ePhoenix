import { formatDate } from '@/lib/catalog/logic';
import { industryPath, postPath, servicePath } from '@/lib/catalog/paths';
import type { CaseStudy, Industry, Post, Service } from '@/lib/catalog/types';
import type { MediaLookup } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import type { RowItem } from '../halyard/rows';

export type { RowItem as LinkItem } from '../halyard/rows';

export const serviceRow = (service: Service): RowItem => ({
  key: service.id,
  title: service.title,
  href: servicePath(service.slug),
  text: service.summary
});

/** The image of a page's hero section (its photo), if it has one. */
const heroImageId = (sections: Industry['sections']): string | null => {
  const hero = sections.find((section) => section.type === 'hero');
  return hero?.type === 'hero' ? hero.data.image : null;
};

/** An industry's photo: the image of its hero section. */
export const industryPhotoId = (industry: Industry): string | null =>
  heroImageId(industry.sections);

/** A service's photo: the image of its hero section. */
export const servicePhotoId = (service: Service): string | null => heroImageId(service.sections);

/** A case study's photo: its cover, else its hero image. */
export const caseStudyPhotoId = (caseStudy: CaseStudy): string | null =>
  caseStudy.cover_media_id ?? heroImageId(caseStudy.sections);

export const industryRow = (industry: Industry, media?: MediaLookup): RowItem => {
  const photo = industryPhotoId(industry);
  return {
    key: industry.id,
    title: industry.name,
    href: industryPath(industry.slug),
    text: industry.summary,
    image: photo && media ? (media[photo] ?? null) : null
  };
};

/** A post's date and reading time, as one small line. */
export const postMeta = (post: Post) => (
  <>
    <time dateTime={post.published_at}>{formatDate(post.published_at)}</time>
    {' · '}
    {uiText.catalog.minutesRead(post.reading_minutes)}
  </>
);

/** A post as a journal row: date and reading time over the title, the excerpt, the cover. */
export const postRow = (post: Post, media?: MediaLookup): RowItem => ({
  key: post.id,
  title: post.title,
  href: postPath(post.slug),
  text: post.excerpt,
  meta: postMeta(post),
  image: post.cover_media_id && media ? (media[post.cover_media_id] ?? null) : null
});
