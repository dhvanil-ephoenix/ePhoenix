'use client';

import { markSaved } from '@/features/editor/mark-saved';
import { schemaFor } from '@ephoenix/content/fields';
import { useStore } from '@tanstack/react-form';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FieldsRenderer } from '@/components/forms/fields-renderer';
import { Icons } from '@/components/icons';
import { IssuesButton } from '@/features/editor/components/issues-button';
import { EditorHeader, type Intent } from '@/features/editor/editor-header';
import { toastIssues } from '@/features/editor/issue-toast';
import { clearSubmitErrors, type Issue } from '@/features/editor/issues';
import { useFormIssues } from '@/features/editor/use-form-issues';
import {
  EditorLayout,
  EntryCard,
  PanelCard,
  sidePanelTitle
} from '@/features/editor/editor-layout';
import { HistoryPanel } from '@/features/history/components/history-panel';
import { ContrastCheck } from '@/features/settings/components/contrast-check';
import { settingsSections } from '@/features/settings/sections';
import { useAppForm } from '@/lib/form';
import { FormIssuesContext } from '@/lib/form-issues';
import { formatDateTime } from '@/lib/format';
import type { DraftInfo } from '@/lib/publishing';
import {
  deleteEntity,
  discardDraft,
  saveAndPreview,
  saveAndPublish,
  saveAndSchedule,
  saveDraft,
  unscheduleDraft
} from '../actions';
import { defOf, EDITABLE, editHref, isKeyed, type EditableKind } from '../entities';
import { SlugNotice } from './slug-notice';

type Row = Record<string, unknown>;

/** Fields that live in the side panel: address, search and listing settings. */
const SIDE_FIELDS = new Set(['slug', 'seo', 'sort', 'published']);

/**
 * The whole edit screen for one editable entity: the header with its
 * actions, descriptor-driven fields (validated by the same rules the server applies) and the side
 * panel. Every action saves a draft first.
 */
export function EntityEditor({
  title,
  description,
  kind,
  entityKey,
  initial,
  isLive,
  draft,
  isNew = false,
  liveSlug = null,
  slugPrefix = null
}: {
  /** The screen's title (a keyed row shows its own title field as it is typed). */
  title: string;
  description?: string;
  kind: EditableKind;
  /** The row id for pages and collections; omitted for singletons. */
  entityKey?: string;
  initial: Row;
  isLive: boolean;
  draft: DraftInfo | null;
  /** A keyed row that has never been saved (its URL is /new). */
  isNew?: boolean;
  /** Published slug and public path prefix, for the slug-change notice. */
  liveSlug?: string | null;
  slugPrefix?: string | null;
}) {
  const router = useRouter();
  const def = defOf(kind);
  const schema = useMemo(() => schemaFor(def.fields), [def.fields]);
  const [busy, setBusy] = useState(false);
  const intentRef = useRef<{ intent: Intent; publishAt?: string }>({ intent: 'draft' });
  const formRef = useRef<HTMLFormElement>(null);

  const run = async (value: Row) => {
    const { intent, publishAt } = intentRef.current;
    // Open the preview tab before any await, so the browser doesn't block it.
    const tab = intent === 'preview' ? window.open('about:blank', '_blank') : null;
    if (tab) tab.opener = null;
    setBusy(true);
    try {
      if (intent === 'publish') {
        const res = await saveAndPublish(kind, value, entityKey);
        if (!res.ok) return void toast.error(res.error);
        toast.success('Published. The site refreshes in a moment.');
      } else if (intent === 'schedule') {
        const res = await saveAndSchedule(kind, value, publishAt ?? '', entityKey);
        if (!res.ok)
          return void toast.error(res.error, { description: 'Your changes are saved as a draft.' });
        toast.success(`Scheduled for ${formatDateTime(res.data)}.`);
      } else if (intent === 'preview') {
        const res = await saveAndPreview(kind, value, entityKey);
        if (!res.ok) {
          tab?.close();
          return void toast.error(res.error);
        }
        if (tab) tab.location.href = res.data.url;
        else window.open(res.data.url, '_blank', 'noopener');
      } else {
        const res = await saveDraft(kind, value, entityKey);
        if (!res.ok) return void toast.error(res.error);
        toast.success('Draft saved. Not live yet.');
      }
      markSaved(form, value);
      if (isNew && entityKey) router.replace(editHref(kind, entityKey));
      else router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const form = useAppForm({
    defaultValues: initial,
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      // The form's rules passed; a rule only a save checks (the stored shape's) may still fail.
      if (issues.saveIssues(value).length) return void failed(value);
      issues.clear();
      return run(value);
    },
    onSubmitInvalid: ({ value }) => failed(value)
  });

  // What needs fixing, once a save has failed (the fields show it).
  const values = useStore(form.store, (s) => s.values);
  const issues = useFormIssues({ kind, rules: schema, values, side: SIDE_FIELDS });

  /** Takes the editor to a problem: its folded item opens, then the field is shown. */
  const reveal = (issue: Issue) => issues.show(issue, () => formRef.current);

  /** A save that failed its rules: say how many fields and which, and go to the first. */
  const failed = (value: unknown) => {
    const found = issues.fail(value);
    if (found[0]) reveal(found[0]);
    toastIssues(found, reveal);
  };

  // Singletons have a fixed key; keyed rows have one once saved.
  const historyKey = isNew ? null : (entityKey ?? def.entityKey);

  const theme = useStore(form.store, (s) => (s.values as Row).theme as Row | undefined);
  const slug = useStore(form.store, (s) => (s.values as Row).slug);

  const submit = (intent: Intent, publishAt?: string) => {
    intentRef.current = { intent, publishAt };
    // Every save checks every rule again (an error left where no field shows it would not clear).
    clearSubmitErrors(form);
    void form.handleSubmit();
  };

  const discard = async () => {
    if (!draft) return;
    setBusy(true);
    const res = await discardDraft(draft.queueId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Draft discarded. The live version is unchanged.');
    router.refresh();
  };

  const remove = async () => {
    if (!entityKey) return;
    setBusy(true);
    const res = await deleteEntity(kind, entityKey);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Deleted.');
    router.replace(EDITABLE[kind].href);
  };

  const unschedule = async () => {
    if (!draft) return;
    setBusy(true);
    const res = await unscheduleDraft(draft.queueId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Unscheduled. It stays a draft.');
    router.refresh();
  };

  const dirty = useStore(form.store, (s) => s.isDirty);
  const typedTitle = useStore(form.store, (s) =>
    def.titleField ? String((s.values as Row)[def.titleField] ?? '') : ''
  );
  const keyed = isKeyed(kind);
  const mainFields = def.fields.filter((field) => !SIDE_FIELDS.has(field.name));
  // Settings is long: its fields come in sections, listed in the side panel.
  const settings = kind === 'site_settings' ? settingsSections(mainFields) : null;
  const sideFields = def.fields.filter((field) => SIDE_FIELDS.has(field.name));

  return (
    <FormIssuesContext.Provider value={issues.context}>
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit('draft');
        }}
      >
        <EditorLayout
          header={
            <EditorHeader
              back={keyed ? { href: def.href, label: def.label } : undefined}
              title={keyed && typedTitle.trim() ? typedTitle : title}
              description={description}
              isLive={isLive}
              draft={draft}
              dirty={dirty}
              tools={<IssuesButton issues={issues.issues} onShow={reveal} />}
              actions={{
                busy,
                onSave: () => submit('draft'),
                onPublish: () => submit('publish'),
                onSchedule: (at) => submit('schedule', at),
                onPreviewDraft: () => submit('preview'),
                onUnschedule: draft?.status === 'scheduled' ? () => void unschedule() : undefined,
                onDiscard: draft ? () => void discard() : undefined,
                onDelete: keyed && isLive ? () => void remove() : undefined
              }}
            />
          }
          panel={
            <>
              {settings ? (
                <nav aria-label='Settings sections' className='grid gap-0.5'>
                  {[
                    ...settings,
                    ...(theme ? [{ id: 'contrast', title: 'Contrast check' }] : [])
                  ].map((section) => (
                    <a
                      key={section.id}
                      href={`#settings-${section.id}`}
                      className='text-muted-foreground hover:bg-muted hover:text-foreground rounded-md px-2 py-1 text-sm'
                    >
                      {section.title}
                    </a>
                  ))}
                </nav>
              ) : null}
              <EntryCard isLive={isLive} draft={draft}>
                {historyKey ? (
                  <a
                    className='text-primary inline-flex items-center gap-1 text-xs hover:underline'
                    href='#history'
                  >
                    <Icons.history className='size-3.5' aria-hidden='true' />
                    Version history
                  </a>
                ) : null}
              </EntryCard>
              {sideFields.length ? (
                <PanelCard title={sidePanelTitle(sideFields.map((field) => field.name))}>
                  <SlugNotice current={slug} live={liveSlug} prefix={slugPrefix} />
                  <FieldsRenderer form={form} fields={sideFields} />
                </PanelCard>
              ) : null}
              {historyKey && (
                <div id='history' className='scroll-mt-40'>
                  <HistoryPanel kind={kind} entityKey={historyKey} />
                </div>
              )}
            </>
          }
        >
          {settings ? (
            <>
              {settings.map((section) => (
                <PanelCard key={section.id} id={`settings-${section.id}`} title={section.title}>
                  <FieldsRenderer form={form} fields={section.fields} />
                </PanelCard>
              ))}
              {theme ? (
                <div id='settings-contrast' className='scroll-mt-40'>
                  <ContrastCheck theme={theme as Record<string, string>} />
                </div>
              ) : null}
            </>
          ) : (
            <PanelCard title='Content'>
              <FieldsRenderer form={form} fields={mainFields} />
            </PanelCard>
          )}
        </EditorLayout>
      </form>
    </FormIssuesContext.Provider>
  );
}
