import { isLivePreviewKind } from '@ephoenix/content/live-preview';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { toSectionForms } from '@/features/pages/sections';
import { DevicePreview } from '@/features/preview/components/device-preview';
import { editHref, labelFor, publicPathOf } from '@/features/publishing/entities';
import { livePreviewDoc } from '@/features/publishing/live-preview-doc';
import { requireAdmin } from '@/lib/auth';
import { loadEditable } from '@/lib/publishing';

type Params = Promise<{ kind: string; key: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { kind, key } = await params;
  if (!isLivePreviewKind(kind) || !z.uuid().safeParse(key).success) return {};
  const editable = await loadEditable(kind, key);
  const title = editable ? labelFor(kind, editable.stored) : null;
  return { title: title ? `Preview: ${title}` : 'Preview' };
}

/**
 * The device preview tab of a sectioned item (outside the dashboard: the whole window is the
 * canvas). The editor tab streams what it holds; until one does, the saved version shows. An item
 * not saved yet (a new one) has nothing saved, so it waits for its editor.
 */
export default async function PreviewPage({ params }: { params: Params }) {
  const { supabase } = await requireAdmin();
  const { kind, key } = await params;
  if (!isLivePreviewKind(kind) || !z.uuid().safeParse(key).success) notFound();
  const editable = await loadEditable(kind, key);
  const saved = editable
    ? livePreviewDoc(kind, {
        ...editable.initial,
        sections: toSectionForms(editable.stored?.sections)
      })
    : null;

  let livePath: string | null = null;
  if (editable?.isLive) {
    if (kind === 'page') {
      const { data } = await supabase.from('pages').select('path').eq('id', key).maybeSingle();
      livePath = data?.path ?? null;
    } else if (kind !== 'section_template' && editable.liveSlug) {
      livePath = publicPathOf(kind, { slug: editable.liveSlug });
    }
  }

  return (
    <DevicePreview
      kind={kind}
      itemKey={key}
      title={editable ? labelFor(kind, editable.stored) : ''}
      siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? null}
      editHref={editHref(kind, key)}
      livePath={livePath}
      saved={saved}
    />
  );
}
