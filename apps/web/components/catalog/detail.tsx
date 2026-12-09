import type { RichText as RichTextDoc } from '@ephoenix/content';
import type { BreadcrumbItem, Graph } from '@ephoenix/seo';
import type { CSSProperties, ReactNode } from 'react';
import { formatDate } from '@/lib/catalog/logic';
import type { CaseStudy, CaseStudyFacts, Tag } from '@/lib/catalog/types';
import type { MediaImage } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import { PageSections } from '../blocks/page-sections';
import type { PageSection } from '../blocks/sections';
import { Breadcrumbs } from '../breadcrumbs';
import { Shard } from '../halyard/art';
import { HxPageTitle } from '../halyard/head';
import { JumpNav } from '../halyard/jump-nav';
import { RowsSection, type RowItem } from '../halyard/rows';
import { Sessions } from '../halyard/sessions';
import { JsonLd } from '../json-ld';
import { PageReady } from '../motion-kit';
import { RichText, richTextHeadings } from '../rich-text';

export type RelatedGroup =
  | { key: string; heading: string; items: RowItem[] }
  | { key: string; heading: string; caseStudies: readonly CaseStudy[] };

/**
 * Internal-link sections under the content: Halyard's ledger rows, or the case studies as its
 * sessions strips.
 */
export function RelatedContent({ groups }: { groups: readonly RelatedGroup[] }) {
  return (
    <>
      {groups.map((group, index) => {
        const headingId = `related-${group.key}`;
        if ('caseStudies' in group) {
          return group.caseStudies.length ? (
            <Sessions
              key={group.key}
              headingId={headingId}
              heading={group.heading}
              caseStudies={group.caseStudies}
            />
          ) : null;
        }
        if (!group.items.length) return null;
        return (
          <div key={group.key} className='hx-sheet' data-tone={index % 2 ? 'a' : 'b'}>
            <RowsSection
              name={`related-${group.key}`}
              headingId={headingId}
              heading={group.heading}
              items={group.items}
            />
          </div>
        );
      })}
    </>
  );
}

/**
 * The case-study facts as a Halyard ledger: client, duration, industry, services, technologies,
 * each an UPPERCASE label over its value in the display serif, between 1px rules.
 */
export function CaseFacts({
  facts,
  clientName
}: {
  facts: CaseStudyFacts;
  clientName: string | null;
}) {
  const all: { label: string; value: string | null }[] = [
    { label: uiText.catalog.client, value: clientName },
    { label: uiText.catalog.duration, value: facts.duration },
    { label: uiText.catalog.industry, value: facts.industry },
    { label: uiText.catalog.servicesFact, value: facts.services },
    { label: uiText.catalog.technologies, value: facts.technologies.join(', ') || null }
  ];
  const cells = all.filter((cell): cell is { label: string; value: string } =>
    Boolean(cell.value?.trim())
  );
  if (!cells.length) return null;
  return (
    <section className='hx-facts' data-8b-section='facts' aria-labelledby='case-facts'>
      <h2 id='case-facts' className='u-sr'>
        {uiText.catalog.facts}
      </h2>
      <dl className='facts__list' style={{ '--facts-cols': cells.length } as CSSProperties}>
        {cells.map((cell) => (
          <div key={cell.label} className='facts__cell'>
            <span className='m-rule' data-8b-motion='rule' aria-hidden='true' />
            <dt className='m-text-4 facts__label'>{cell.label}</dt>
            <dd className='facts__value'>{cell.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

interface DetailPageProps {
  path: string;
  title: string;
  trail: readonly BreadcrumbItem[];
  jsonLd: Graph;
  sections: readonly PageSection[];
  /** Shown right under the hero (or at the top when there is no hero). */
  afterHero?: ReactNode;
  related: readonly RelatedGroup[];
}

/**
 * A service, industry or case study page: breadcrumbs, its sections, then related content before
 * a closing call-to-action (when the last section is one).
 */
export function DetailPage({
  path,
  title,
  trail,
  jsonLd,
  sections,
  afterHero,
  related
}: DetailPageProps) {
  const last = sections.at(-1);
  const closing = last?.type === 'cta_banner' ? [last] : [];
  const body = closing.length ? sections.slice(0, -1) : [...sections];
  const startsWithHero = body[0]?.type === 'hero';
  const hero = startsWithHero ? body.slice(0, 1) : [];
  const rest = startsWithHero ? body.slice(1) : body;

  return (
    <main id='main' tabIndex={-1}>
      <JsonLd data={jsonLd} />
      <Breadcrumbs trail={trail} />
      {startsWithHero ? null : <HxPageTitle title={title} />}
      {hero.length ? <PageSections sections={hero} path={path} /> : null}
      {afterHero}
      <PageSections sections={rest} path={path} firstIndex={hero.length} />
      <RelatedContent groups={related} />
      {closing.length ? (
        <PageSections sections={closing} path={path} firstIndex={sections.length - 1} />
      ) : null}
      <PageReady />
    </main>
  );
}

interface ArticleProps {
  title: string;
  trail: readonly BreadcrumbItem[];
  jsonLd: Graph;
  authorName: string;
  publishedAt: string;
  readingMinutes: number;
  cover: MediaImage | null;
  body: RichTextDoc;
  tags: readonly Tag[];
  related: readonly RelatedGroup[];
}

/**
 * A blog post in Halyard's editorial type: the meta line as an UPPERCASE label, the title (64px
 * at most), the cover as a wide torn photo, the body at a reading measure, the tags as small
 * outline pills. When the body has two or more h2 sections, a navigator beside it lists them and
 * jumps to each, marking the one being read (on phones, a contents list above the body).
 */
export function ArticleView({
  title,
  trail,
  jsonLd,
  authorName,
  publishedAt,
  readingMinutes,
  cover,
  body,
  tags,
  related
}: ArticleProps) {
  const headings = richTextHeadings(body);
  const contents =
    headings.length > 1 ? headings.map(({ id, text }) => ({ anchor: id, label: text })) : [];
  return (
    <main id='main' tabIndex={-1}>
      <JsonLd data={jsonLd} />
      <Breadcrumbs trail={trail} />
      <article className='hx-article' data-8b-section='article' aria-labelledby='article-title'>
        <header className='article__head'>
          <ul className='m-text-4 article__meta'>
            <li>
              {uiText.catalog.writtenBy} {authorName}
            </li>
            <li>
              <time dateTime={publishedAt}>{formatDate(publishedAt)}</time>
            </li>
            <li>{uiText.catalog.minutesRead(readingMinutes)}</li>
          </ul>
          <h1 id='article-title' className='article__title'>
            {title}
          </h1>
        </header>
        {cover ? (
          <Shard
            image={cover}
            cut='a'
            sizes='(max-width: 960px) 100vw, 1100px'
            className='article__cover'
            priority
          />
        ) : null}
        {contents.length ? (
          <aside className='article__aside'>
            <JumpNav label={uiText.catalog.inThisArticle} links={contents} layout='rail' />
          </aside>
        ) : null}
        <RichText value={body} className='article__body' anchors={contents.length > 0} />
        {tags.length ? (
          <ul className='article__tags' aria-label={uiText.catalog.tags}>
            {tags.map((tag) => (
              <li key={tag.id} className='m-text-4'>
                {tag.name}
              </li>
            ))}
          </ul>
        ) : null}
      </article>
      <RelatedContent groups={related} />
      <PageReady />
    </main>
  );
}
