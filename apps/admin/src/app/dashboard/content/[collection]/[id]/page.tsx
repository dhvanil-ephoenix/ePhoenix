import { isCollectionType } from '@ephoenix/content';
import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { EntityEditor } from '@/features/publishing/components/entity-editor';
import { labelFor } from '@/features/publishing/entities';
import { loadEditable } from '@/lib/publishing';

export default async function CollectionItemPage({
  params
}: {
  params: Promise<{ collection: string; id: string }>;
}) {
  const { collection, id } = await params;
  if (!isCollectionType(collection)) notFound();
  const editable = await loadEditable(collection, id);
  if (!editable || (!editable.isLive && !editable.draft)) notFound();

  return (
    <PageContainer>
      <EntityEditor
        title={labelFor(collection, editable.stored)}
        key={editable.draft?.updatedAt ?? 'live'}
        kind={collection}
        entityKey={editable.key}
        initial={editable.initial}
        isLive={editable.isLive}
        draft={editable.draft}
      />
    </PageContainer>
  );
}
