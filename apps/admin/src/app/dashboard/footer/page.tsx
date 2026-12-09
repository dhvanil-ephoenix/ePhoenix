import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { EntityEditor } from '@/features/publishing/components/entity-editor';
import { loadEditable } from '@/lib/publishing';

export const metadata = { title: 'Footer' };

export default async function FooterPage() {
  const editable = await loadEditable('footer');
  if (!editable) notFound();
  return (
    <PageContainer>
      <EntityEditor
        title='Footer'
        description='Link columns, legal links and what the footer shows from Settings.'
        key={editable.draft?.updatedAt ?? 'live'}
        kind='footer'
        initial={editable.initial}
        isLive={editable.isLive}
        draft={editable.draft}
      />
    </PageContainer>
  );
}
