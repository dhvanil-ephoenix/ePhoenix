import type { Metadata } from 'next';
import { draftMode } from 'next/headers';
import { notFound } from 'next/navigation';
import { PageSections } from '@/components/blocks/page-sections';
import { PageReady } from '@/components/motion-kit';
import { loadTemplateSections } from '@/lib/section-templates';

type Params = { params: Promise<{ id: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Cache Components needs at least one entry; '-' is never a template id, so it renders the 404. */
export function generateStaticParams(): { id: string }[] {
  return [{ id: '-' }];
}

/**
 * /preview/template/<id>: one section template on its own, for the admin's preview pane. A
 * template has no page of its own, so this exists only in a draft preview (anyone else gets a
 * 404). It shows the template's open draft when the preview carries one, else the published one,
 * under its own section id so a click in the preview selects it in the template editor.
 */
export default async function TemplatePreviewPage({ params }: Params) {
  const { id } = await params;
  if (!(await draftMode()).isEnabled) notFound();
  const section = (await loadTemplateSections([id])).get(id);
  if (!section) notFound();
  return (
    <main id='main' tabIndex={-1}>
      <PageSections sections={[section]} path={`/preview/template/${id}`} />
      <PageReady />
    </main>
  );
}
