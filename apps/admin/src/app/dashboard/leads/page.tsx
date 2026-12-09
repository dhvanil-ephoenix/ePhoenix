import Link from 'next/link';
import { EmptyState } from '@/components/app/empty-state';
import { ListSearch } from '@/components/app/list-search';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { SimplePagination } from '@/components/simple-pagination';
import { Button } from '@/components/ui/button';
import { LeadsTable } from '@/features/leads/components/leads-table';
import {
  LEAD_STATUSES,
  leadQuery,
  leadSearchFilter,
  parseLeadFilters
} from '@/features/leads/filters';
import { requireAdmin } from '@/lib/auth';
import { pastEnd } from '@/lib/page-range';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Leads' };

const PAGE_SIZE = 25;

export default async function LeadsPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const filters = parseLeadFilters(await searchParams);
  const { supabase } = await requireAdmin();
  const from = (filters.page - 1) * PAGE_SIZE;

  // Filtered, counted and paged in SQL.
  let query = supabase
    .from('leads')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, from + PAGE_SIZE - 1);
  if (filters.status) query = query.eq('status', filters.status);
  const search = leadSearchFilter(filters.q);
  if (search) query = query.or(search);
  const { data: rows, error, count: rowCount } = await query;
  // A page number past the end (an old link) is an empty page, not an error.
  const past = pastEnd(error);
  if (error && !past) throw error;
  const data = past ? [] : (rows ?? []);
  const count = past ? past.total : rowCount;

  return (
    <PageContainer
      pageTitle='Leads'
      pageDescription='Every form submission. New leads are also emailed to the address in Settings.'
      pageHeaderAction={
        <Button
          variant='outline'
          nativeButton={false}
          render={
            <a
              href={`/dashboard/leads/export${leadQuery({ status: filters.status, q: filters.q })}`}
              aria-label='Export these leads as CSV'
            />
          }
        >
          Export CSV
        </Button>
      }
    >
      <nav aria-label='Filter by status' className='mb-3 flex flex-wrap gap-1'>
        {[null, ...LEAD_STATUSES].map((status) => (
          <Link
            key={status ?? 'all'}
            href={`/dashboard/leads${leadQuery({ status, q: filters.q })}`}
            aria-current={filters.status === status ? 'page' : undefined}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm capitalize',
              filters.status === status ? 'bg-muted font-medium' : 'text-muted-foreground'
            )}
          >
            {status ?? 'All'}
          </Link>
        ))}
      </nav>
      <ListSearch
        label='Search name, email or company'
        placeholder='Name, email or company'
        className='mb-4'
      />
      {data.length === 0 ? (
        filters.q || filters.status ? (
          <EmptyState
            icon={Icons.search}
            title='No results'
            description='No leads match this search or status.'
          />
        ) : (
          <EmptyState
            icon={Icons.inbox}
            title='No leads yet'
            description='Form submissions from the site appear here, newest first.'
          />
        )
      ) : (
        <LeadsTable leads={data} now={new Date().toISOString()} />
      )}
      <SimplePagination
        page={filters.page}
        pageCount={Math.ceil((count ?? 0) / PAGE_SIZE)}
        href={(page) => `/dashboard/leads${leadQuery({ ...filters, page })}`}
      />
    </PageContainer>
  );
}
