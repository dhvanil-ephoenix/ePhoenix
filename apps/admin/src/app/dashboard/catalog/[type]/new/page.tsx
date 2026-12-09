import { randomUUID } from 'node:crypto';
import { catalog, isCatalogType } from '@ephoenix/content';
import { emptyItem } from '@ephoenix/content/fields';
import { getSiteSettings } from '@ephoenix/db/queries';
import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { PageBuilder } from '@/features/pages/components/page-builder';
import { EntityEditor } from '@/features/publishing/components/entity-editor';
import { EDITABLE } from '@/features/publishing/entities';
import { requireAdmin } from '@/lib/auth';

export default async function NewCatalogItemPage({
  params
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  if (!isCatalogType(type)) notFound();
  const { supabase } = await requireAdmin();
  const def = catalog[type];
  // The row id is chosen now, so saving twice never creates two rows.
  const id = randomUUID();
  const initial = emptyItem(EDITABLE[type].fields);

  if (def.sections) {
    const settings = await getSiteSettings(supabase);
    const seo = (settings.seo ?? {}) as { title_template?: string };
    return (
      <PageContainer>
        <PageBuilder
          kind={type}
          isNew
          pageId={id}
          initial={{ ...initial, sections: [] }}
          isLive={false}
          draft={null}
          siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? null}
          siteName={settings.name}
          titleTemplate={seo.title_template || '%s'}
          livePath={null}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <EntityEditor
        title={`New ${def.singular}`}
        kind={type}
        entityKey={id}
        initial={initial}
        isLive={false}
        draft={null}
        isNew
      />
    </PageContainer>
  );
}
