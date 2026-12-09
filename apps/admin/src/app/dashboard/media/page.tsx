import { mediaUrl } from '@ephoenix/db/queries';
import Link from 'next/link';
import { EmptyState } from '@/components/app/empty-state';
import { ListSearch } from '@/components/app/list-search';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { SimplePagination } from '@/components/simple-pagination';
import { MediaBulkUpload } from '@/features/media/components/media-bulk-upload';
import { MediaLibrary } from '@/features/media/components/media-library';
import { requireAdmin } from '@/lib/auth';
import { likePattern, pageParam, queryParam } from '@/lib/page-params';
import { pastEnd } from '@/lib/page-range';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Media' };

const PAGE_SIZE = 30;
const TYPES = { all: 'All', image: 'Images', video: 'Videos' } as const;
type MediaFilter = keyof typeof TYPES;

export default async function MediaPage({
  searchParams
}: {
  searchParams: Promise<{ page?: string; q?: string; type?: string; view?: string }>;
}) {
  const params = await searchParams;
  const page = pageParam(params.page);
  const q = queryParam(params.q);
  const type: MediaFilter =
    params.type === 'image' || params.type === 'video' ? params.type : 'all';
  const view = params.view === 'list' ? 'list' : 'grid';
  const { supabase } = await requireAdmin();

  // One page, filtered and counted in SQL.
  let query = supabase
    .from('media')
    .select('id, path, alt, width, height, mime, bytes, created_at', { count: 'exact' })
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .order('id')
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.ilike('alt', likePattern(q));
  if (type !== 'all') query = query.like('mime', `${type}/%`);
  const { data, error, count } = await query;
  // A page number past the end shows an empty page with the real page count.
  const past = pastEnd(error);
  if (error && !past) throw error;

  const items = (past ? [] : (data ?? [])).map(({ path, ...rest }) => ({
    ...rest,
    url: mediaUrl(path)
  }));
  const total = past ? past.total : (count ?? 0);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  /** This screen's address with some params changed (and back to page 1 unless given). */
  const href = (change: Record<string, string | null>) => {
    const next = new URLSearchParams();
    const merged = {
      q: q || null,
      type: type === 'all' ? null : type,
      view: view === 'grid' ? null : view,
      ...change
    };
    for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
    const s = next.toString();
    return `/dashboard/media${s ? `?${s}` : ''}`;
  };

  return (
    <PageContainer
      pageTitle='Media'
      pageDescription='Every image and short video on the site. Drop files anywhere here to upload them. Files in use cannot be deleted, and deleted ones can be restored from Changes.'
      pageHeaderAction={<MediaBulkUpload />}
    >
      <div className='mb-4 flex flex-wrap items-center gap-2'>
        <ListSearch label='Search by alt text' placeholder='Search by alt text' />
        <nav aria-label='Filter by type' className='bg-muted flex rounded-md p-0.5'>
          {(Object.keys(TYPES) as MediaFilter[]).map((key) => (
            <Link
              key={key}
              href={href({ type: key === 'all' ? null : key })}
              aria-current={type === key ? 'page' : undefined}
              className={cn(
                'rounded px-2.5 py-1 text-sm',
                type === key
                  ? 'bg-background font-medium shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {TYPES[key]}
            </Link>
          ))}
        </nav>
        <nav aria-label='View' className='ml-auto flex rounded-md border p-0.5'>
          {(['grid', 'list'] as const).map((key) => {
            const Glyph = key === 'grid' ? Icons.galleryVerticalEnd : Icons.list;
            return (
              <Link
                key={key}
                href={href({
                  view: key === 'grid' ? null : key,
                  page: page > 1 ? String(page) : null
                })}
                aria-current={view === key ? 'page' : undefined}
                aria-label={key === 'grid' ? 'Show as a grid' : 'Show as a list'}
                title={key === 'grid' ? 'Grid' : 'List'}
                className={cn(
                  'flex size-7 items-center justify-center rounded',
                  view === key
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Glyph className='size-4' />
              </Link>
            );
          })}
        </nav>
      </div>
      {items.length === 0 ? (
        q || type !== 'all' ? (
          <EmptyState
            icon={Icons.search}
            title='No results'
            description='Nothing matches this search or type.'
          />
        ) : (
          <EmptyState
            icon={Icons.media}
            title='Nothing uploaded yet'
            description='Upload images and videos with the button above, or drop them on this page.'
          />
        )
      ) : (
        <MediaLibrary items={items} view={view} />
      )}
      <SimplePagination
        page={page}
        pageCount={pageCount}
        href={(p) => href({ page: p > 1 ? String(p) : null })}
      />
    </PageContainer>
  );
}
