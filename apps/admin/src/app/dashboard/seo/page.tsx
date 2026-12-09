import Link from 'next/link';
import PageContainer from '@/components/layout/page-container';
import { SimplePagination } from '@/components/simple-pagination';
import { Badge } from '@/components/ui/badge';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { ScoreBadge } from '@/features/seo/components/checklist-view';
import { DeleteRedirectButton, RedirectForm } from '@/features/seo/components/redirect-form';
import { isSeoKind, loadSeoEntries, SEO_KINDS, type SeoKind } from '@/features/seo/load';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { pageParam } from '@/lib/page-params';
import { pastEnd } from '@/lib/page-range';
import { cn } from '@/lib/utils';

export const metadata = { title: 'SEO' };

const TOOLS = { orphans: 'Orphan pages', broken: 'Broken links', redirects: 'Redirects' } as const;
type Tab = SeoKind | keyof typeof TOOLS;
const PAGE_SIZE = 25;

export default async function SeoPage({
  searchParams
}: {
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const params = await searchParams;
  const tab: Tab =
    params.tab && (isSeoKind(params.tab) || params.tab in TOOLS) ? (params.tab as Tab) : 'page';
  const page = pageParam(params.page);
  const tabs: [Tab, string][] = [
    ...(Object.keys(SEO_KINDS) as SeoKind[]).map((k) => [k, SEO_KINDS[k].label] as [Tab, string]),
    ...(Object.keys(TOOLS) as (keyof typeof TOOLS)[]).map((k) => [k, TOOLS[k]] as [Tab, string])
  ];

  return (
    <PageContainer
      pageTitle='SEO'
      pageDescription='Checklist scores for every public page, links that need attention and redirects.'
    >
      <nav aria-label='SEO views' className='mb-4 flex flex-wrap gap-1 border-b'>
        {tabs.map(([key, label]) => (
          <Link
            key={key}
            href={`/dashboard/seo?tab=${key}`}
            aria-current={key === tab ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm',
              key === tab
                ? 'border-primary font-medium'
                : 'text-muted-foreground border-transparent'
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {isSeoKind(tab)
        ? await scores(tab, page)
        : tab === 'redirects'
          ? await redirects(page)
          : await report(tab)}
    </PageContainer>
  );
}

async function scores(kind: SeoKind, page: number) {
  const { entries, total, pageSize } = await loadSeoEntries(kind, { page, pageSize: PAGE_SIZE });
  if (entries.length === 0) return <EmptyState title='Nothing published yet' />;
  return (
    <>
      <div className='rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Page</TableHead>
              <TableHead>Score</TableHead>
              <TableHead>To fix</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <Link
                    href={`/dashboard/seo/${kind}/${e.id}`}
                    className='font-medium hover:underline'
                  >
                    {e.title || e.path}
                  </Link>
                  <div className='text-muted-foreground font-mono text-xs'>{e.path}</div>
                </TableCell>
                <TableCell>
                  <ScoreBadge score={e.score} />
                </TableCell>
                <TableCell className='text-muted-foreground text-xs'>
                  {e.items
                    .filter((i) => i.status !== 'pass')
                    .map((i) => i.label)
                    .join(' · ') || 'Nothing'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <SimplePagination
        page={page}
        pageCount={Math.ceil(total / pageSize)}
        href={(p) => `/dashboard/seo?tab=${kind}&page=${p}`}
      />
    </>
  );
}

async function report(kind: 'orphans' | 'broken') {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc('seo_report', { p_kind: kind });
  if (error) throw error;
  if (data.length === 0) {
    return <EmptyState title={kind === 'orphans' ? 'No orphan pages' : 'No broken links'} />;
  }
  return (
    <div className='rounded-md border'>
      <Table>
        <TableHeader>
          <TableRow>
            {kind === 'orphans' ? (
              <>
                <TableHead>Page nothing links to</TableHead>
                <TableHead>Type</TableHead>
              </>
            ) : (
              <>
                <TableHead>Broken link</TableHead>
                <TableHead>Found in</TableHead>
              </>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((r, i) => (
            <TableRow key={`${r.id}-${r.href}-${i}`}>
              {kind === 'orphans' ? (
                <>
                  <TableCell>
                    <span className='font-medium'>{r.title}</span>
                    <div className='text-muted-foreground font-mono text-xs'>{r.path}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant='outline'>{r.kind.replace('_', ' ')}</Badge>
                  </TableCell>
                </>
              ) : (
                <>
                  <TableCell className='font-mono text-xs'>{r.href}</TableCell>
                  <TableCell>{r.path}</TableCell>
                </>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

async function redirects(page: number) {
  const { supabase } = await requireAdmin();
  const from = (page - 1) * PAGE_SIZE;
  const {
    data: rows,
    error,
    count: rowCount
  } = await supabase
    .from('redirects')
    .select('source_path, target_path, status, created_at', { count: 'exact' })
    .order('source_path')
    .range(from, from + PAGE_SIZE - 1);
  // A page number past the end (an old link) is an empty page, not an error.
  const past = pastEnd(error);
  if (error && !past) throw error;
  const data = past ? [] : (rows ?? []);
  const count = past ? past.total : rowCount;
  return (
    <div className='grid gap-6'>
      <section aria-labelledby='add-redirect'>
        <h2 id='add-redirect' className='mb-3 text-base font-medium'>
          Add a redirect
        </h2>
        <RedirectForm />
        <p className='text-muted-foreground mt-2 text-sm'>
          Changing a slug or page path adds its redirect automatically.
        </p>
      </section>
      {data.length === 0 ? (
        <EmptyState title='No redirects' />
      ) : (
        <div className='rounded-md border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Old address</TableHead>
                <TableHead>New address</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Added</TableHead>
                <TableHead className='text-right'>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((r) => (
                <TableRow key={r.source_path}>
                  <TableCell className='font-mono text-xs'>{r.source_path}</TableCell>
                  <TableCell className='font-mono text-xs'>{r.target_path}</TableCell>
                  <TableCell>{r.status}</TableCell>
                  <TableCell className='whitespace-nowrap'>
                    {formatDateTime(r.created_at)}
                  </TableCell>
                  <TableCell className='text-right'>
                    <DeleteRedirectButton source={r.source_path} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <SimplePagination
        page={page}
        pageCount={Math.ceil((count ?? 0) / PAGE_SIZE)}
        href={(p) => `/dashboard/seo?tab=redirects&page=${p}`}
      />
    </div>
  );
}

function EmptyState({ title }: { title: string }) {
  return (
    <Empty className='border'>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>Nothing needs attention here.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
