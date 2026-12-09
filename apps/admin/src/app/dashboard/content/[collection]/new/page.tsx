import { randomUUID } from 'node:crypto';
import { collections, isCollectionType } from '@ephoenix/content';
import { emptyItem } from '@ephoenix/content/fields';
import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { EntityEditor } from '@/features/publishing/components/entity-editor';
import { EDITABLE } from '@/features/publishing/entities';
import { requireAdmin } from '@/lib/auth';

export default async function NewCollectionItemPage({
  params
}: {
  params: Promise<{ collection: string }>;
}) {
  const { collection } = await params;
  if (!isCollectionType(collection)) notFound();
  await requireAdmin();
  const def = collections[collection];
  return (
    <PageContainer>
      <EntityEditor
        title={`New ${def.singular}`}
        kind={collection}
        // The row id is chosen now, so saving twice never creates two rows.
        entityKey={randomUUID()}
        initial={emptyItem(EDITABLE[collection].fields)}
        isLive={false}
        draft={null}
        isNew
      />
    </PageContainer>
  );
}
