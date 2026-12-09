import { getSiteSettings } from '@ephoenix/db/queries';
import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { PageBuilder } from '@/features/pages/components/page-builder';
import { toSectionForms } from '@/features/pages/sections';
import { requireAdmin } from '@/lib/auth';
import { loadEditable } from '@/lib/publishing';

export const metadata = { title: 'Page builder' };

export default async function PageBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const editable = await loadEditable('page', id);
  if (!editable || (!editable.isLive && !editable.draft)) notFound();
  const { supabase } = await requireAdmin();
  const [settings, { data: live }] = await Promise.all([
    getSiteSettings(supabase),
    supabase.from('pages').select('path').eq('id', editable.key).maybeSingle()
  ]);

  const sections = toSectionForms(editable.stored?.sections);
  const seo = (settings.seo ?? {}) as { title_template?: string };

  return (
    <PageContainer>
      <PageBuilder
        key={editable.draft?.updatedAt ?? 'live'}
        pageId={editable.key}
        initial={{ ...editable.initial, sections }}
        isLive={editable.isLive}
        draft={editable.draft}
        siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? null}
        siteName={settings.name}
        titleTemplate={seo.title_template || '%s'}
        livePath={live?.path ?? null}
      />
    </PageContainer>
  );
}
