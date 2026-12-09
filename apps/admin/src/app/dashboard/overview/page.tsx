import { getSiteSettings } from '@ephoenix/db/queries';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icons, type Icon } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { buttonVariants } from '@/components/ui/button';
import { listChangesets } from '@/features/history/core';
import { entityName } from '@/features/history/labels';
import { averageScore, load, scoreTone, type Loaded } from '@/features/overview/core';
import { loadSeoEntriesWith } from '@/features/seo/load';
import { requireAdmin } from '@/lib/auth';
import { formatDateTime, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Overview' };

const LIST = 5;

type Supabase = Awaited<ReturnType<typeof requireAdmin>>['supabase'];

/** What needs attention: drafts, schedules, new leads, recent changes and the site's search health. */
export default async function OverviewPage() {
  const { supabase, user, role } = await requireAdmin();
  const now = new Date();
  const [settings, drafts, scheduled, leads, changes, seo] = await Promise.all([
    getSiteSettings(supabase),
    load('drafts', () => queue(supabase, 'draft')),
    load('scheduled changes', () => queue(supabase, 'scheduled')),
    load('leads', () => newLeads(supabase)),
    load('changes', () => listChangesets(supabase, { limit: LIST })),
    load('search health', () => seoHealth(supabase))
  ]);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? null;

  return (
    <PageContainer
      pageTitle='Overview'
      pageDescription={
        <>
          <span data-testid='site-name'>{settings.name}</span> · signed in as{' '}
          <span data-testid='admin-email'>{user.email}</span> ({role})
        </>
      }
      pageHeaderAction={
        <div className='flex flex-wrap gap-2'>
          <Link href='/dashboard/pages?new=1' className={buttonVariants()}>
            <Icons.add />
            New page
          </Link>
          <Link
            href='/dashboard/catalog/post/new'
            className={buttonVariants({ variant: 'outline' })}
          >
            <Icons.post />
            New blog post
          </Link>
          <Link href='/dashboard/media' className={buttonVariants({ variant: 'outline' })}>
            <Icons.upload />
            Upload media
          </Link>
          {siteUrl ? (
            <a
              href={siteUrl}
              target='_blank'
              rel='noreferrer'
              className={buttonVariants({ variant: 'ghost' })}
            >
              View site
              <Icons.openExternal />
            </a>
          ) : null}
        </div>
      }
    >
      <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
        <OverviewCard
          title='Waiting to publish'
          icon={Icons.post}
          result={drafts}
          count={(d) => d.total}
          link={{ href: '/dashboard/publishing', label: 'Open Publishing' }}
          empty='No drafts. Saved changes wait here until they are published.'
        >
          {(d) =>
            d.items.map((item) => (
              <Row
                key={item.id}
                href={item.href}
                title={item.name}
                meta={timeAgo(item.updatedAt, now)}
                metaTitle={formatDateTime(item.updatedAt)}
              />
            ))
          }
        </OverviewCard>

        <OverviewCard
          title='Scheduled'
          icon={Icons.calendar}
          result={scheduled}
          count={(d) => d.total}
          link={{ href: '/dashboard/publishing', label: 'Open Publishing' }}
          empty='Nothing scheduled. Schedule a draft from its editor or from Publishing.'
        >
          {(d) =>
            d.items.map((item) => (
              <Row
                key={item.id}
                href={item.href}
                title={item.name}
                meta={formatDateTime(item.publishAt)}
              />
            ))
          }
        </OverviewCard>

        <OverviewCard
          title='New leads'
          icon={Icons.inbox}
          result={leads}
          count={(d) => d.total}
          link={{ href: '/dashboard/leads?status=new', label: 'Open Leads' }}
          empty='No new leads. Enquiries from the site’s forms land here.'
        >
          {(d) =>
            d.items.map((lead) => (
              <Row
                key={lead.id}
                href={`/dashboard/leads/${lead.id}`}
                title={lead.full_name}
                detail={lead.company}
                meta={timeAgo(lead.created_at, now)}
                metaTitle={formatDateTime(lead.created_at)}
              />
            ))
          }
        </OverviewCard>

        <OverviewCard
          title='Recent changes'
          icon={Icons.history}
          result={changes}
          link={{ href: '/dashboard/changes', label: 'Open Changes' }}
          empty='No changes yet. Every save and publish is recorded here.'
        >
          {(rows) =>
            rows.map((row) => (
              <Row
                key={row.id}
                href={`/dashboard/changes/${row.id}`}
                title={row.title}
                detail={`${row.created_by_name ?? row.via}${row.status === 'reverted' ? ' · reverted' : ''}`}
                meta={timeAgo(row.created_at, now)}
                metaTitle={formatDateTime(row.created_at)}
              />
            ))
          }
        </OverviewCard>

        <SeoCard result={seo} />
      </div>
    </PageContainer>
  );
}

// ── Queries ───────────────────────────────────────────────────────────────

async function queue(supabase: Supabase, status: 'draft' | 'scheduled') {
  const query = supabase
    .from('publish_queue')
    .select('id, entity_type, entity_key, label, publish_at, updated_at', { count: 'exact' })
    .eq('status', status)
    .limit(LIST);
  const { data, error, count } = await (status === 'scheduled'
    ? query.order('publish_at', { ascending: true })
    : query.order('updated_at', { ascending: false }));
  if (error) throw error;
  return {
    total: count ?? 0,
    items: (data ?? []).map((row) => {
      const entity = entityName(row.entity_type, row.entity_key, row.label);
      return {
        id: row.id,
        name: entity.text,
        href: entity.href ?? '/dashboard/publishing',
        publishAt: row.publish_at,
        updatedAt: row.updated_at
      };
    })
  };
}

async function newLeads(supabase: Supabase) {
  const { data, error, count } = await supabase
    .from('leads')
    .select('id, full_name, company, created_at', { count: 'exact' })
    .eq('status', 'new')
    .order('created_at', { ascending: false })
    .limit(LIST);
  if (error) throw error;
  return { total: count ?? 0, items: data ?? [] };
}

/** The pages' average search score, and how many orphan pages and broken links there are. */
async function seoHealth(supabase: Supabase) {
  const [pages, orphans, broken] = await Promise.all([
    loadSeoEntriesWith(supabase, 'page', { pageSize: 100 }),
    supabase.rpc('seo_report', { p_kind: 'orphans' }),
    supabase.rpc('seo_report', { p_kind: 'broken' })
  ]);
  if (orphans.error) throw orphans.error;
  if (broken.error) throw broken.error;
  return {
    score: averageScore(pages.entries.map((entry) => entry.score)),
    pages: pages.entries.length,
    orphans: orphans.data.length,
    broken: broken.data.length
  };
}

// ── Parts ─────────────────────────────────────────────────────────────────

function OverviewCard<T>({
  title,
  icon: Glyph,
  result,
  count,
  link,
  empty,
  children
}: {
  title: string;
  icon: Icon;
  result: Loaded<T>;
  /** The total behind the list, when the list shows only the first few. */
  count?: (data: T) => number;
  link: { href: string; label: string };
  empty: string;
  children: (data: T) => ReactNode[];
}) {
  const rows = result.ok ? children(result.data) : [];
  const total = result.ok && count ? count(result.data) : null;
  return (
    <section aria-label={title} className='bg-card flex min-w-0 flex-col rounded-lg border'>
      <header className='flex items-center gap-2 border-b px-4 py-3'>
        <Glyph className='text-muted-foreground size-4' aria-hidden='true' />
        <h2 className='text-sm font-medium'>{title}</h2>
        {total !== null ? (
          <span className='bg-muted text-muted-foreground ml-auto rounded-md px-1.5 py-0.5 text-xs tabular-nums'>
            {total}
          </span>
        ) : null}
      </header>
      <div className='flex-1 p-1.5'>
        {!result.ok ? (
          <p className='text-muted-foreground px-2.5 py-6 text-center text-sm'>
            Could not load this just now. Reload to try again.
          </p>
        ) : rows.length ? (
          <ul className='grid grid-cols-[minmax(0,1fr)]'>{rows}</ul>
        ) : (
          <p className='text-muted-foreground px-2.5 py-6 text-center text-sm'>{empty}</p>
        )}
      </div>
      <footer className='border-t px-4 py-2.5'>
        <Link href={link.href} className='text-muted-foreground hover:text-foreground text-xs'>
          {link.label} →
        </Link>
      </footer>
    </section>
  );
}

function Row({
  href,
  title,
  detail,
  meta,
  metaTitle
}: {
  href: string;
  title: string;
  detail?: string | null;
  meta: string;
  metaTitle?: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className='hover:bg-muted/60 flex items-baseline gap-3 rounded-md px-2.5 py-1.5 text-sm'
      >
        <span className='min-w-0 flex-1 truncate'>
          <span className='font-medium'>{title}</span>
          {detail ? <span className='text-muted-foreground'> · {detail}</span> : null}
        </span>
        <span className='text-muted-foreground shrink-0 text-xs' title={metaTitle}>
          {meta}
        </span>
      </Link>
    </li>
  );
}

/** A dot beside a figure: green when good, amber when it needs work, red when poor. */
const TONE = {
  good: 'bg-status-live',
  fair: 'bg-status-changed',
  poor: 'bg-status-danger',
  none: null
} as const;

function SeoCard({
  result
}: {
  result: Loaded<{ score: number | null; pages: number; orphans: number; broken: number }>;
}) {
  return (
    <section aria-label='Search health' className='bg-card flex min-w-0 flex-col rounded-lg border'>
      <header className='flex items-center gap-2 border-b px-4 py-3'>
        <Icons.seo className='text-muted-foreground size-4' aria-hidden='true' />
        <h2 className='text-sm font-medium'>Search health</h2>
      </header>
      {result.ok ? (
        <ul className='grid flex-1 grid-cols-3 divide-x py-1.5'>
          <Stat
            label={`Average score${result.data.pages ? ` of ${result.data.pages} pages` : ''}`}
            value={result.data.score === null ? '—' : String(result.data.score)}
            tone={TONE[scoreTone(result.data.score)]}
            href='/dashboard/seo'
          />
          <Stat
            label='Broken links'
            value={String(result.data.broken)}
            tone={result.data.broken ? TONE.poor : TONE.good}
            href='/dashboard/seo?tab=broken'
          />
          <Stat
            label='Orphan pages'
            value={String(result.data.orphans)}
            tone={result.data.orphans ? TONE.fair : TONE.good}
            href='/dashboard/seo?tab=orphans'
          />
        </ul>
      ) : (
        <p className='text-muted-foreground flex-1 px-4 py-6 text-center text-sm'>
          Could not load this just now. Reload to try again.
        </p>
      )}
      <footer className='border-t px-4 py-2.5'>
        <Link href='/dashboard/seo' className='text-muted-foreground hover:text-foreground text-xs'>
          Open SEO →
        </Link>
      </footer>
    </section>
  );
}

function Stat({
  label,
  value,
  tone,
  href
}: {
  label: string;
  value: string;
  tone: string | null;
  href: string;
}) {
  return (
    <li className='px-1.5'>
      <Link href={href} className='hover:bg-muted/60 grid content-start gap-1 rounded-md px-2 py-3'>
        <span className='flex items-center gap-2 text-2xl font-semibold tabular-nums'>
          {value}
          {tone ? <span aria-hidden='true' className={cn('size-2 rounded-full', tone)} /> : null}
        </span>
        <span className='text-muted-foreground text-xs'>{label}</span>
      </Link>
    </li>
  );
}
