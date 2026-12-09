import { catalog, isCatalogType } from '@ephoenix/content';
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

export async function generateMetadata({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  return { title: isCatalogType(type) ? catalog[type].label : 'Catalogue' };
}

export default async function CatalogListPage({
  params,
  searchParams
}: {
  params: Promise<{ type: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { type } = await params;
  if (!isCatalogType(type)) notFound();
  const def = catalog[type];
  const listParams = parseListParams(await searchParams);
  const { supabase } = await requireAdmin();
  const source = listSourceFor(type);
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
      pageDescription={
        def.pathPrefix
          ? `Each one has a page at ${def.pathPrefix}<slug>. Changes stay drafts until published.`
          : 'Changes stay drafts until published.'
      }
      pageHeaderAction={create}
    >
      <EntityTable
        kind={type}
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
