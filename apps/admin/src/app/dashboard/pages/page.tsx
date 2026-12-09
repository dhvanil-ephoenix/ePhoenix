import PageContainer from '@/components/layout/page-container';
import { EntityTable } from '@/components/entity-table/entity-table';
import { listSourceFor, parseListParams } from '@/features/lists/core';
import { loadEntityList } from '@/features/lists/query';
import { NewPageDialog } from '@/features/pages/components/new-page-dialog';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Pages' };

export default async function PagesPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const params = parseListParams(raw);
  const { supabase } = await requireAdmin();
  const list = await loadEntityList(supabase, listSourceFor('page'), params);
  const create = <NewPageDialog defaultOpen={raw.new === '1'} />;

  return (
    <PageContainer
      pageTitle='Pages'
      pageDescription='Every page is built from sections. Changes stay drafts until published.'
      pageHeaderAction={create}
    >
      <EntityTable
        kind='page'
        rows={list.rows}
        total={list.total}
        params={params}
        titleLabel='Page'
        detailLabel='Path'
        showThumbs={false}
        icon='page'
        noun={{ one: 'page', many: 'pages' }}
        siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? null}
        now={new Date().toISOString()}
      />
    </PageContainer>
  );
}
