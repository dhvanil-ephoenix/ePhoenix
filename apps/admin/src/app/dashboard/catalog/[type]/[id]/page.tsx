import { catalog, isCatalogType } from '@ephoenix/content';
import { getSiteSettings } from '@ephoenix/db/queries';
import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { PageBuilder } from '@/features/pages/components/page-builder';
import { toSectionForms } from '@/features/pages/sections';
import { EntityEditor } from '@/features/publishing/components/entity-editor';
import { labelFor, publicPathOf } from '@/features/publishing/entities';
import { requireAdmin } from '@/lib/auth';
import { loadEditable } from '@/lib/publishing';

export default async function CatalogItemPage({
  params
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const { type, id } = await params;
  if (!isCatalogType(type)) notFound();
  const editable = await loadEditable(type, id);
  if (!editable || (!editable.isLive && !editable.draft)) notFound();
  const def = catalog[type];
  const title = labelFor(type, editable.stored);

  if (def.sections) {
    const { supabase } = await requireAdmin();
    const settings = await getSiteSettings(supabase);
    const seo = (settings.seo ?? {}) as { title_template?: string };
    return (
      <PageContainer>
        <PageBuilder
          key={editable.draft?.updatedAt ?? 'live'}
          kind={type}
          pageId={editable.key}
          initial={{ ...editable.initial, sections: toSectionForms(editable.stored?.sections) }}
          isLive={editable.isLive}
          draft={editable.draft}
          siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? null}
          siteName={settings.name}
          titleTemplate={seo.title_template || '%s'}
          livePath={
            editable.isLive && editable.liveSlug
              ? publicPathOf(type, { slug: editable.liveSlug })
              : null
          }
          liveSlug={editable.liveSlug}
          slugPrefix={def.pathPrefix}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <EntityEditor
        title={title}
        key={editable.draft?.updatedAt ?? 'live'}
        kind={type}
        entityKey={editable.key}
        initial={editable.initial}
        isLive={editable.isLive}
        draft={editable.draft}
        liveSlug={editable.liveSlug}
        slugPrefix={def.pathPrefix}
      />
    </PageContainer>
  );
}
