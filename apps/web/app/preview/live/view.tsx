import { caseStudyFactsSchema } from '@ephoenix/content';
import type { LivePreviewDoc, LivePreviewKind } from '@ephoenix/content/live-preview';
import { PageSections } from '@/components/blocks/page-sections';
import { CaseFacts } from '@/components/catalog/detail';
import { HxPageTitle } from '@/components/halyard/head';
import { previewItems, previewRuns, type PreviewRun } from '@/lib/live-preview';

/** A section the editor still has to fix, shown where it will be. */
function InvalidNotice({
  label,
  message,
  top
}: {
  label: string;
  message: string;
  /** First thing on the page: clear the site's fixed header. */
  top: boolean;
}) {
  return (
    <aside
      role='note'
      style={{
        margin: top ? '120px auto 16px' : '16px auto',
        maxWidth: 960,
        padding: '14px 18px',
        border: '2px dashed #d97706',
        borderRadius: 8,
        background: '#fffbeb',
        color: '#78350f',
        font: '500 14px/1.45 system-ui, sans-serif'
      }}
    >
      <strong>{label}</strong> needs fixing before it shows: {message}
    </aside>
  );
}

function Runs({
  runs,
  path,
  atTop = false
}: {
  runs: readonly PreviewRun[];
  path: string;
  /** These runs start the page (nothing above them but the header). */
  atTop?: boolean;
}) {
  return runs.map((run, i) =>
    run.kind === 'invalid' ? (
      <InvalidNotice
        key={`invalid-${run.id}`}
        label={run.label}
        message={run.message}
        top={atTop && i === 0}
      />
    ) : (
      <PageSections
        key={`run-${run.sections[0]?.id ?? run.firstIndex}`}
        sections={run.sections}
        path={path}
        firstIndex={run.firstIndex}
        editable
        markSections
        withBridge={false}
      />
    )
  );
}

/**
 * The page as the editor has it now. Pages and section templates are their sections; services,
 * industries and case studies follow the detail page (the title when there is no hero, a case
 * study's facts under the hero). Breadcrumbs, related links and structured data need saved rows,
 * so the live preview leaves them out.
 */
export async function LivePreviewView({
  kind,
  doc
}: {
  kind: LivePreviewKind;
  doc: LivePreviewDoc;
}) {
  const items = previewItems(doc.sections);
  if (!items.length) {
    return (
      <p style={{ padding: '96px 24px', textAlign: 'center', font: '15px system-ui, sans-serif' }}>
        Add a section and it appears here as you type.
      </p>
    );
  }
  if (kind === 'page' || kind === 'section_template') {
    return <Runs runs={previewRuns(items)} path={doc.path} atTop />;
  }

  const first = items[0];
  const startsWithHero = first?.kind === 'section' && first.section.type === 'hero';
  const head = startsWithHero ? items.slice(0, 1) : [];
  const rest = startsWithHero ? items.slice(1) : items;
  const facts =
    kind === 'case_study' && doc.caseStudy
      ? caseStudyFactsSchema.safeParse(doc.caseStudy.facts)
      : null;
  // Numbered on from the hero, as on the live page.
  const restRuns = previewRuns(rest).map((run) =>
    run.kind === 'sections' ? { ...run, firstIndex: run.firstIndex + head.length } : run
  );
  return (
    <>
      {startsWithHero ? null : <HxPageTitle title={doc.title || 'Untitled'} />}
      <Runs runs={previewRuns(head)} path={doc.path} atTop />
      {facts?.success ? (
        <CaseFacts facts={facts.data} clientName={doc.caseStudy?.clientName ?? null} />
      ) : null}
      <Runs runs={restRuns} path={doc.path} />
    </>
  );
}
