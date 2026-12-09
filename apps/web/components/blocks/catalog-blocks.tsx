import { layoutOf, type CaseStudiesBlock, type CollectionGridBlock } from '@ephoenix/content';
import {
  absoluteUrl,
  getSiteUrl,
  itemListNode,
  jsonLdGraph,
  type ItemListEntry
} from '@ephoenix/seo';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import {
  groupServicesByCategory,
  pageHref,
  paginate,
  parsePageParam,
  POSTS_PAGE_SIZE
} from '@/lib/catalog/logic';
import {
  loadAuthor,
  loadCaseStudies,
  loadIndustries,
  loadPosts,
  loadServiceCategories,
  loadServices,
  loadTags
} from '@/lib/catalog/loaders';
import {
  CATALOG_BASE,
  caseStudyPath,
  categoryAnchor,
  industryPath,
  postPath,
  servicePath
} from '@/lib/catalog/paths';
import { loadMediaMany } from '@/lib/media';
import { uiText } from '@/lib/ui-text';
import { industryPhotoId, industryRow, postMeta, postRow, servicePhotoId } from '../catalog/views';
import { ButtonLink } from '../halyard/art';
import { CaseShowcase } from '../halyard/case-showcase';
import { FIELD_COUNT, Field, type FieldItem } from '../halyard/field';
import { Gallery } from '../halyard/gallery';
import { PostCards } from '../halyard/post-cards';
import { LedgerRows, RowsCarousel, RowsSection } from '../halyard/rows';
import { CaseCarousel, Sessions } from '../halyard/sessions';
import { Signals, signalLabel, type SignalItem } from '../halyard/signals';
import { JsonLd } from '../json-ld';

export type SearchParamsPromise = Promise<Record<string, string | string[] | undefined>>;

interface GridProps {
  data: CollectionGridBlock;
  headingId: string;
  /** Path of the page the block is on (for the ItemList @id). */
  path: string;
  /** The page's query, read only by the paginated posts listing. */
  searchParams?: SearchParamsPromise;
}

/** ItemList JSON-LD for a listing grid. */
function ListSchema({
  path,
  listKey,
  entries
}: {
  path: string;
  listKey: string;
  entries: ItemListEntry[];
}) {
  const siteUrl = getSiteUrl();
  const node = itemListNode(absoluteUrl(siteUrl, path), listKey, entries);
  return node ? <JsonLd data={jsonLdGraph([node])} /> : null;
}

const entry = (name: string, href: string): ItemListEntry => ({
  name,
  url: absoluteUrl(getSiteUrl(), href)
});
const take = <T,>(rows: readonly T[], limit: number | null) =>
  limit ? rows.slice(0, limit) : [...rows];

/**
 * Services as Halyard's signals. Grouped by category: one item per category (anchored
 * #<category-slug>, so /services#<slug> lands on it) with its service count and its services as
 * links, and, away from /services itself, a link to its place there. Otherwise one item per
 * service, with its summary, linked to its page. An ItemList of every service either way.
 */
async function ServicesGrid({ data, path, headingId }: GridProps) {
  const [categories, services] = await Promise.all([loadServiceCategories(), loadServices()]);
  const groups = groupServicesByCategory(categories, services);
  const listed = data.groupByCategory
    ? groups.flatMap((group) => group.services)
    : take(
        [...services].sort((a, b) => a.sort - b.sort),
        data.limit
      );
  if (!listed.length) return null;
  const onServicesPage = path === CATALOG_BASE.service;
  // Each service link previews its page on hover: its photo, title and summary.
  const photos = data.groupByCategory ? await loadMediaMany(listed.map(servicePhotoId)) : {};
  const photoOf = (service: (typeof listed)[number]) => {
    const id = servicePhotoId(service);
    return id ? (photos[id] ?? null) : null;
  };

  const items: SignalItem[] = data.groupByCategory
    ? groups.map(({ category, services: inCategory }, index) => ({
        key: category.id,
        id: category.slug,
        title: category.name,
        label: signalLabel(index, inCategory.length),
        copy: category.description,
        href: onServicesPage ? null : categoryAnchor(category.slug),
        links: inCategory.map((service) => ({
          key: service.id,
          title: service.title,
          href: servicePath(service.slug),
          card: { title: service.title, text: service.summary, image: photoOf(service) }
        }))
      }))
    : listed.map((service, index) => ({
        key: service.id,
        title: service.title,
        label: String(index + 1).padStart(2, '0'),
        copy: service.summary,
        href: servicePath(service.slug)
      }));

  return (
    <>
      <Signals
        heading={data.heading}
        choice={data}
        intro={data.intro}
        headingId={headingId}
        stack={uiText.halyard.practiceStack(items.length)}
        items={items}
      />
      <ListSchema
        path={path}
        listKey='services'
        entries={listed.map((s) => entry(s.title, servicePath(s.slug)))}
      />
    </>
  );
}

/** Case studies → Halyard's sessions: one strip per case study on the red sheet. */
async function CaseStudiesGrid({ data, path, headingId }: GridProps) {
  const caseStudies = await loadCaseStudies({ limit: data.limit ?? 12 });
  if (!caseStudies.length) return null;
  const Section = layoutOf('collection_grid', data) === 'carousel' ? CaseCarousel : Sessions;
  return (
    <>
      <Section
        heading={data.heading}
        choice={data}
        intro={data.intro}
        headingId={headingId}
        caseStudies={caseStudies}
      />
      <ListSchema
        path={path}
        listKey='case-studies'
        entries={caseStudies.map((c) => entry(c.title, caseStudyPath(c.slug)))}
      />
    </>
  );
}

/**
 * Industries as Halyard's field notes when the list holds exactly five, each with a photo: the
 * heading, the intro as the statement, five torn photos, a link to every industry. Null otherwise
 * (the list shows as the industry index).
 */
async function industriesField({ data, path, headingId }: GridProps) {
  if (data.limit !== FIELD_COUNT) return null;
  const all = await loadIndustries();
  const chosen = all.slice(0, FIELD_COUNT);
  const media = await loadMediaMany(chosen.map(industryPhotoId));
  const items: FieldItem[] = chosen.flatMap((industry) => {
    const id = industryPhotoId(industry);
    const image = id ? media[id] : undefined;
    return image
      ? [{ key: industry.id, name: industry.name, href: industryPath(industry.slug), image }]
      : [];
  });
  if (items.length < FIELD_COUNT) return null;
  return (
    <>
      <Field
        heading={data.heading}
        choice={data}
        statement={data.intro}
        headingId={headingId}
        items={items}
        total={all.length}
        allHref={CATALOG_BASE.industry}
      />
      <ListSchema
        path={path}
        listKey='industries'
        entries={chosen.map((i) => entry(i.name, industryPath(i.slug)))}
      />
    </>
  );
}

/** Ledger rows, or a carousel of cards when the block's layout (Design) is carousel. */
function Rows({
  data,
  ...props
}: {
  data: CollectionGridBlock;
  name: string;
  headingId: string;
  items: Parameters<typeof RowsSection>[0]['items'];
}) {
  const Section = layoutOf('collection_grid', data) === 'carousel' ? RowsCarousel : RowsSection;
  return <Section {...props} heading={data.heading} choice={data} intro={data.intro} />;
}

/** Industries as the index: numbered ruled rows, the name, the summary and a torn photo. */
async function IndustriesGrid({ data, path, headingId }: GridProps) {
  const industries = take(await loadIndustries(), data.limit);
  const media = await loadMediaMany(industries.map(industryPhotoId));
  return (
    <>
      <Rows
        data={data}
        name='industries'
        headingId={headingId}
        items={industries.map((industry) => industryRow(industry, media))}
      />
      <ListSchema
        path={path}
        listKey='industries'
        entries={industries.map((i) => entry(i.name, industryPath(i.slug)))}
      />
    </>
  );
}

/**
 * Industries or services as the gallery (the gallery layout): tall cards in a carousel, each with
 * its icon (industries) or number, name and summary, and its photo on hover. Services are listed
 * in their own order, as the list does.
 */
async function GalleryGrid({ data, path, headingId }: GridProps) {
  const industries = data.collection === 'industries';
  const entries = industries
    ? take(await loadIndustries(), data.limit).map((industry) => ({
        key: industry.id,
        href: industryPath(industry.slug),
        name: industry.name,
        text: industry.summary,
        iconId: industry.icon_media_id,
        photoId: industryPhotoId(industry)
      }))
    : take(
        [...(await loadServices())].sort((a, b) => a.sort - b.sort),
        data.limit
      ).map((service) => ({
        key: service.id,
        href: servicePath(service.slug),
        name: service.title,
        text: service.summary,
        iconId: null,
        photoId: servicePhotoId(service)
      }));
  if (!entries.length) return null;
  const media = await loadMediaMany(entries.flatMap((e) => [e.iconId, e.photoId]));
  const image = (id: string | null) => (id ? (media[id] ?? null) : null);
  return (
    <>
      <Gallery
        headingId={headingId}
        heading={data.heading}
        choice={data}
        intro={data.intro}
        label={industries ? uiText.catalog.industries : uiText.catalog.services}
        cue={industries ? uiText.catalog.viewIndustry : uiText.catalog.viewService}
        items={entries.map(({ iconId, photoId, ...entry }) => ({
          ...entry,
          icon: image(iconId),
          photo: image(photoId)
        }))}
      />
      <ListSchema
        path={path}
        listKey={industries ? 'industries' : 'services'}
        entries={entries.map((e) => entry(e.name, e.href))}
      />
    </>
  );
}

/**
 * The latest posts as cards (the cards layout): two by two, with their covers, tags, authors and
 * a link to the blog, unless the block is on the blog itself.
 */
async function PostCardsGrid({ data, path, headingId }: GridProps) {
  const { items } = await loadPosts({ pageSize: data.limit ?? POSTS_PAGE_SIZE });
  const authorIds = [...new Set(items.map((post) => post.author_id).filter(Boolean))];
  const [tags, authors] = await Promise.all([
    loadTags(),
    Promise.all(authorIds.map((id) => loadAuthor(id)))
  ]);
  const tagName = new Map(tags.map((tag) => [tag.id, tag.name]));
  const authorOf = new Map(
    authors.flatMap((author) => (author ? [[author.id, author] as const] : []))
  );
  const media = await loadMediaMany([
    ...items.map((post) => post.cover_media_id),
    ...[...authorOf.values()].map((author) => author.avatar_media_id)
  ]);
  const photo = (id: string | null) => (id ? (media[id] ?? null) : null);
  return (
    <>
      <PostCards
        headingId={headingId}
        heading={data.heading}
        choice={data}
        intro={data.intro}
        all={
          path === CATALOG_BASE.post
            ? null
            : { href: CATALOG_BASE.post, label: uiText.catalog.allPosts }
        }
        posts={items.map((post) => {
          const author = post.author_id ? authorOf.get(post.author_id) : undefined;
          return {
            key: post.id,
            href: postPath(post.slug),
            title: post.title,
            excerpt: post.excerpt,
            cover: photo(post.cover_media_id),
            tags: post.tag_ids.flatMap((id) => tagName.get(id) ?? []).slice(0, 3),
            meta: postMeta(post),
            author: author ? { name: author.name, photo: photo(author.avatar_media_id) } : null
          };
        })}
      />
      <ListSchema
        path={path}
        listKey='posts'
        entries={items.map((p) => entry(p.title, postPath(p.slug)))}
      />
    </>
  );
}

/** The latest posts as the journal: dated ruled rows with their covers. */
async function LatestPosts(props: GridProps) {
  const { data, path, headingId } = props;
  if (layoutOf('collection_grid', data) === 'cards') return <PostCardsGrid {...props} />;
  const { items } = await loadPosts({ pageSize: data.limit ?? POSTS_PAGE_SIZE });
  const media = await loadMediaMany(items.map((p) => p.cover_media_id));
  return (
    <>
      <Rows
        data={data}
        name='posts'
        headingId={headingId}
        items={items.map((post) => postRow(post, media))}
      />
      <ListSchema
        path={path}
        listKey='posts'
        entries={items.map((p) => entry(p.title, postPath(p.slug)))}
      />
    </>
  );
}

/**
 * The paginated blog listing (?page=N, paginated in SQL). Reads the query inside a Suspense
 * boundary so the rest of the page stays static. Invalid or out-of-range pages are 404
 * (generateMetadata catches them first, so crawlers get a real 404 status).
 */
async function PostsListing({ path, searchParams }: GridProps) {
  const query = (await searchParams) ?? {};
  const page = parsePageParam(query.page);
  if (page === null) notFound();
  const { items, total } = await loadPosts({ page });
  const pages = paginate(total, page, POSTS_PAGE_SIZE);
  if (page > pages.totalPages) notFound();
  const media = await loadMediaMany(items.map((p) => p.cover_media_id));
  return (
    <>
      {pages.prev ? <link rel='prev' href={pageHref(path, pages.prev)} /> : null}
      {pages.next ? <link rel='next' href={pageHref(path, pages.next)} /> : null}
      {items.length ? (
        <LedgerRows items={items.map((post) => postRow(post, media))} />
      ) : (
        <p className='m-text-6 rows__empty'>{uiText.catalog.noPosts}</p>
      )}
      {pages.totalPages > 1 ? (
        <nav className='hx-pager' aria-label={uiText.catalog.pagination}>
          <span className='m-text-4 pager__count'>
            {uiText.catalog.pageOf(pages.page, pages.totalPages)}
          </span>
          <span className='pager__links'>
            {pages.prev ? (
              <ButtonLink href={pageHref(path, pages.prev)} variant='outline' arrow={false}>
                {uiText.catalog.previous}
              </ButtonLink>
            ) : null}
            {pages.next ? (
              <ButtonLink href={pageHref(path, pages.next)} variant='outline'>
                {uiText.catalog.next}
              </ButtonLink>
            ) : null}
          </span>
        </nav>
      ) : null}
      <ListSchema
        path={path}
        listKey='posts'
        entries={items.map((p) => entry(p.title, postPath(p.slug)))}
      />
    </>
  );
}

/**
 * collection_grid: services → Halyard's signals (grouped by category with #<slug> anchors, or one
 * item per service); case studies → sessions; five industries with photos → field notes; other
 * industries → the industry index; posts → the journal. The carousel layout (Design) turns case
 * studies, industries and the latest posts into a carousel of cards; the cards layout sets the
 * latest posts two by two; the gallery layout sets industries or services as tall cards whose
 * photo shows on hover (other collections keep the list for both); services and the paginated
 * blog listing otherwise keep their own look.
 */
export async function CollectionGrid(props: GridProps) {
  const { data, headingId } = props;
  if (
    layoutOf('collection_grid', data) === 'gallery' &&
    (data.collection === 'industries' || data.collection === 'services')
  ) {
    return <GalleryGrid {...props} />;
  }
  if (data.collection === 'services') return <ServicesGrid {...props} />;
  if (data.collection === 'case_studies') return <CaseStudiesGrid {...props} />;
  // A chosen carousel wins over the five-photo field notes.
  if (data.collection === 'industries' && layoutOf('collection_grid', data) !== 'carousel') {
    const field = await industriesField(props);
    if (field) return field;
  }
  if (data.collection === 'industries') return <IndustriesGrid {...props} />;
  if (data.limit !== null) return <LatestPosts {...props} />;
  return (
    <RowsSection
      name='posts'
      headingId={headingId}
      heading={data.heading}
      choice={data}
      intro={data.intro}
      items={[]}
    >
      <Suspense fallback={null}>
        <PostsListing {...props} />
      </Suspense>
    </RowsSection>
  );
}

/** case_studies: chosen case studies (order kept) or the latest, as Halyard's sessions strips. */
export async function CaseStudiesSection({
  data,
  headingId
}: {
  data: CaseStudiesBlock;
  headingId: string;
}) {
  const caseStudies = await loadCaseStudies({ ids: data.caseStudyIds, limit: data.limit });
  if (!caseStudies.length) return null;
  const layout = layoutOf('case_studies', data);
  const Section =
    layout === 'showcase' ? CaseShowcase : layout === 'carousel' ? CaseCarousel : Sessions;
  return (
    <Section
      heading={data.heading}
      choice={data}
      intro={data.intro}
      headingId={headingId}
      caseStudies={caseStudies}
    />
  );
}
