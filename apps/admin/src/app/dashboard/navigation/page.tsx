import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { EntityEditor } from '@/features/publishing/components/entity-editor';
import { loadEditable } from '@/lib/publishing';

export const metadata = { title: 'Navigation' };

export default async function NavigationPage() {
  const editable = await loadEditable('header_nav');
  if (!editable) notFound();
  return (
    <PageContainer>
      <EntityEditor
        title='Navigation'
        description='The header menu: up to 8 items. Add groups to an item to turn it into a mega-menu; use the arrows to reorder.'
        key={editable.draft?.updatedAt ?? 'live'}
        kind='header_nav'
        initial={editable.initial}
        isLive={editable.isLive}
        draft={editable.draft}
      />
    </PageContainer>
  );
}
