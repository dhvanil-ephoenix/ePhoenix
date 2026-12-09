import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CmsPage, cmsPageMetadata } from '@/components/cms-page';
import { loadPagePaths, pathFromSegments } from '@/lib/pages';

type Params = {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Every published page except the home page is prerendered at build time. */
export async function generateStaticParams(): Promise<{ path: string[] }[]> {
  const pages = await loadPagePaths();
  const params = pages
    .map((page) => page.path)
    .filter((path) => path !== '/')
    .map((path) => ({ path: path.slice(1).split('/') }));
  // Cache Components needs at least one entry; '-' is never a page path, so it renders the 404.
  return params.length ? params : [{ path: ['-'] }];
}

export async function generateMetadata({ params, searchParams }: Params): Promise<Metadata> {
  const path = pathFromSegments((await params).path);
  return (path && (await cmsPageMetadata(path, searchParams))) || {};
}

/** Custom pages from the page builder, single segment or nested. Unknown paths are 404. */
export default async function CatchAllPage({ params, searchParams }: Params) {
  const path = pathFromSegments((await params).path);
  if (!path) notFound();
  // The query is passed on unread; only the paginated blog listing reads it (inside Suspense).
  return <CmsPage path={path} searchParams={searchParams} />;
}
