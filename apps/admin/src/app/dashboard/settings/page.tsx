import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { EntityEditor } from '@/features/publishing/components/entity-editor';
import { loadEditable } from '@/lib/publishing';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const editable = await loadEditable('site_settings');
  if (!editable) notFound();
  return (
    <PageContainer>
      <EntityEditor
        title='Settings'
        description='Identity, contact details, social links, search defaults, images and theme colours.'
        // Remount when the draft changes so the form shows the saved values.
        key={editable.draft?.updatedAt ?? 'live'}
        kind='site_settings'
        initial={editable.initial}
        isLive={editable.isLive}
        draft={editable.draft}
      />
    </PageContainer>
  );
}
