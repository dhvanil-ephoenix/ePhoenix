import { collections, isCollectionType } from '@ephoenix/content';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EntityTable } from '@/components/entity-table/entity-table';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { buttonVariants } from '@/components/ui/button';
import { navIconFor } from '@/config/nav-config';
import { listSourceFor, parseListParams } from '@/features/lists/core';
import { loadEntityList } from '@/features/lists/query';
import { requireAdmin } from '@/lib/auth';

export async function generateMetadata({ params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  return { title: isCollectionType(collection) ? collections[collection].label : 'Content' };
}

export default async function CollectionPage({
  params,
  searchParams
}: {
  params: Promise<{ collection: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { collection } = await params;
  if (!isCollectionType(collection)) notFound();
  const def = collections[collection];
  const listParams = parseListParams(await searchParams);
  const { supabase } = await requireAdmin();
  const source = listSourceFor(collection);
  const list = await loadEntityList(supabase, source, listParams);
  const titleField = def.fields.find((field) => field.name === def.titleField);
  const create = (
    <Link href={`${source.base}/new`} className={buttonVariants()}>
      <Icons.add />
      New {def.singular}
    </Link>
  );

  return (
    <PageContainer
      pageTitle={def.label}
      pageDescription='Every change is a draft until it is published. Lower order numbers come first.'
      pageHeaderAction={create}
    >
      <EntityTable
        kind={collection}
        rows={list.rows}
        total={list.total}
        params={listParams}
        titleLabel={titleField?.label ?? 'Title'}
        detailLabel={source.detailField ? 'Slug' : null}
        showThumbs={source.imageField !== null}
        icon={navIconFor(source.base) ?? 'page'}
        noun={{ one: def.singular, many: def.label.toLowerCase() }}
        siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? null}
        now={new Date().toISOString()}
        createAction={create}
      />
    </PageContainer>
  );
}
