'use client';

import { markSaved } from '@/features/editor/mark-saved';
import {
  BLOCK_TYPES,
  blockRegistry,
  headingOutline,
  copySection,
  isBlockType,
  sectionForm,
  type BlockType
} from '@ephoenix/content';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { schemaFor } from '@ephoenix/content/fields';
import { useStore } from '@tanstack/react-form';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { FieldsRenderer } from '@/components/forms/fields-renderer';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ComponentPicker, type PickerTab } from '@/features/editor/component-picker';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { IssuesButton } from '@/features/editor/components/issues-button';
import { EditorHeader, type Intent } from '@/features/editor/editor-header';
import { toastIssues, issueLine } from '@/features/editor/issue-toast';
import {
  clearSubmitErrors,
  customPartOf,
  sectionIndexes,
  type Issue
} from '@/features/editor/issues';
import { useFormIssues } from '@/features/editor/use-form-issues';
import {
  EditorLayout,
  EntryCard,
  PanelCard,
  sidePanelTitle
} from '@/features/editor/editor-layout';
import {
  deleteEntity,
  discardDraft,
  saveAndPreview,
  saveAndPublish,
  saveAndSchedule,
  unscheduleDraft
} from '@/features/publishing/actions';
import type { LivePreviewKind } from '@ephoenix/content/live-preview';
import { UndoRedo } from '@/features/editor/undo-redo';
import { HistoryPanel } from '@/features/history/components/history-panel';
import { livePreviewDoc } from '@/features/publishing/live-preview-doc';
import { useEditorChannel } from '@/features/preview/use-preview-channel';
import {
  editorWindowName,
  focusOrOpen,
  previewHref,
  previewWindowName
} from '@/features/preview/windows';
import {
  defOf,
  EDITABLE,
  editHref,
  publicPathOf,
  type EditableKind
} from '@/features/publishing/entities';
import { useAppForm } from '@/lib/form';
import { FormIssuesContext } from '@/lib/form-issues';
import { formatDateTime } from '@/lib/format';
import type { DraftInfo } from '@/lib/publishing';
import { SlugNotice } from '@/features/publishing/components/slug-notice';
import { listSectionTemplates } from '../actions';
import { toSectionForms } from '../sections';
import { UndoHistory } from '../history';
import { newSection, sectionOps, type SectionForm, type SectionsForm } from '../section-ops';
import { BLOCK_CATEGORIES, BLOCK_META, designChips, sectionSummary } from '../block-meta';
import { CustomBuilder } from './custom-builder';
import { contentFields, DesignFields, SectionTabs } from './section-tabs';
import { OutlinePanel } from './outline-panel';
import { SectionCard } from './section-card';
import { SerpPreview } from './serp-preview';
import { VisualEditor, type VisualActions, type VisualPanel } from './visual-editor';

type Row = Record<string, unknown>;
// oxlint-disable-next-line typescript/no-explicit-any -- descriptor-driven form values
type AnyField = any;

export type { SectionForm };

/**
 * The editor's place for one page in this tab (sessionStorage; may be unavailable): the open
 * section, the custom section part being edited, and whether the visual editor is on.
 */
type Place = { open: string | null; part: string | null; visual: boolean };
function readPlace(key: string): Place {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(key) ?? 'null') as Partial<Place> | null;
    return {
      open: typeof raw?.open === 'string' ? raw.open : null,
      part: typeof raw?.part === 'string' ? raw.part : null,
      visual: raw?.visual === true
    };
  } catch {
    return { open: null, part: null, visual: false };
  }
}
function writePlace(key: string, place: Place) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(place));
  } catch {
    // Storage can be blocked; the place is simply not kept.
  }
}

/** Form-level rules: the entity's own fields plus each section's block form. */
function builderSchema(kind: EditableKind) {
  const sectionRules = z.discriminatedUnion(
    'type',
    BLOCK_TYPES.map((type) =>
      z.object({
        id: z.uuid(),
        type: z.literal(type),
        hidden: z.boolean(),
        data: sectionForm(type).schema
      })
    ) as unknown as [z.ZodObject, ...z.ZodObject[]]
  );
  return schemaFor(EDITABLE[kind].fields).extend({
    sections: z.array(sectionRules).max(40, 'A page holds at most 40 sections')
  });
}

// Built once per kind: the schema only depends on the field definitions.
const schemas = new Map<EditableKind, ReturnType<typeof builderSchema>>();
function schemaOf(kind: EditableKind) {
  let schema = schemas.get(kind);
  if (!schema) {
    schema = builderSchema(kind);
    schemas.set(kind, schema);
  }
  return schema;
}

/** Fields that live in the side panel (the address and search settings); the rest are main. */
const SIDE_FIELDS = new Set(['path', 'slug', 'seo']);
/** How long typing has to pause before the preview tab is sent the page. */
const PREVIEW_DEBOUNCE_MS = 200;

/**
 * Page builder: the page's fields and SEO and its sections (add, reorder by
 * arrows or drag, hide, duplicate, delete). Preview opens the device preview
 * tab, which renders the form as it is a moment after each change on phone,
 * tablet, laptop and desktop, without saving anything. The visual editor
 * (wide screens) edits the same form full-screen beside the live page.
 */
export function PageBuilder({
  kind = 'page',
  isNew = false,
  pageId,
  initial,
  isLive,
  draft,
  siteUrl,
  siteName,
  titleTemplate,
  livePath,
  liveSlug = null,
  slugPrefix = null
}: {
  /** A sectioned kind: page, service, industry or case_study. */
  kind?: EditableKind;
  /** Never saved yet (its URL is /new). */
  isNew?: boolean;
  /** The row id. */
  pageId: string;
  initial: Row & { sections: SectionForm[] };
  isLive: boolean;
  draft: DraftInfo | null;
  siteUrl: string | null;
  siteName: string;
  titleTemplate: string;
  /** The published path (null for a page that isn't live yet). */
  livePath: string | null;
  liveSlug?: string | null;
  slugPrefix?: string | null;
}) {
  const router = useRouter();
  // A section template holds exactly one section, and never a shared one (the database refuses
  // anything else), so its editor offers neither more sections nor templates of templates.
  const isTemplate = kind === 'section_template';
  const maxSections = isTemplate ? 1 : 40;
  const [busy, setBusy] = useState(false);
  // Where the editor was (open section, custom section part), kept for this tab across the
  // remount that follows each save, so a save never loses your place.
  const placeKey = `ephx-builder:${pageId}`;
  const [open, setOpen] = useState<string | null>(initial.sections[0]?.id ?? null);
  // The visual editor (full screen), and its side panel's tab.
  const [visual, setVisual] = useState(false);
  const [panel, setPanel] = useState<VisualPanel>('layers');
  // A custom section's row or element to select (a field there failed, or a click in the preview).
  const [customFocus, setCustomFocus] = useState<{ id: string; nonce: number } | null>(null);
  // The custom section part being edited, which a reloaded preview scrolls to.
  const editingPart = useRef<string | null>(null);
  // Restored after mount (never in the server render, so hydration matches). The place is only
  // written once restored, so the first render's defaults never overwrite it.
  const [placeReady, setPlaceReady] = useState(false);
  useEffect(() => {
    const place = readPlace(placeKey);
    if (place.open && initial.sections.some((s) => s.id === place.open)) setOpen(place.open);
    if (place.part) {
      editingPart.current = place.part;
      setCustomFocus({ id: place.part, nonce: Date.now() });
    }
    if (place.visual && siteUrl) {
      setVisual(true);
      if (place.open) setPanel('edit');
    }
    setPlaceReady(true);
    // Once, for this mount.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (placeReady) writePlace(placeKey, { open, part: editingPart.current, visual });
  }, [placeKey, open, visual, placeReady]);
  // The visual editor covers the screen: the dashboard behind it does not scroll.
  useEffect(() => {
    if (!visual) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = before;
    };
  }, [visual]);
  // The component picker, and the section waiting for its delete to be confirmed.
  const [picking, setPicking] = useState(false);
  const [deleting, setDeleting] = useState<{ index: number; label: string } | null>(null);
  // The section being saved as a template, and the name typed for it.
  const [templating, setTemplating] = useState<{ id: string; name: string } | null>(null);
  const queryClient = useQueryClient();
  const templates = useQuery({
    queryKey: ['section-templates'],
    queryFn: async () => {
      const res = await listSectionTemplates();
      if (!res.ok) throw new Error(res.error);
      return res.data;
    }
  });
  const saveAsTemplate = async (section: SectionForm, name: string) => {
    // The template keeps its own copy (new ids), so the page and the template stay independent.
    const copy = copySection(structuredClone(section));
    const res = await saveAndPublish(
      'section_template',
      { name: name.trim(), sections: [copy] },
      crypto.randomUUID()
    );
    if (!res.ok) return void toast.error(res.error);
    toast.success(`Saved as the template “${name.trim()}”.`);
    setTemplating(null);
    void queryClient.invalidateQueries({ queryKey: ['section-templates'] });
  };
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  // 'share': the preview tab asked for a draft link (saved here, sent back to it).
  const intent = useRef<{ intent: Intent | 'share'; publishAt?: string }>({ intent: 'draft' });
  const formRef = useRef<HTMLFormElement>(null);

  // Where the preview pane opens: the page itself, or for a template (which has no page) the
  // site's template preview route.
  const previewPath = (value: Row) =>
    isTemplate ? `/preview/template/${pageId}` : (publicPathOf(kind, value) ?? '/');

  const run = async (value: Row) => {
    const { intent: what, publishAt } = intent.current;
    const path = previewPath(value);
    // Open the preview tab before any await, so the browser does not block it.
    const tab = what === 'preview' ? window.open('about:blank', '_blank') : null;
    if (tab) tab.opener = null;
    setBusy(true);
    try {
      if (what === 'publish') {
        const res = await saveAndPublish(kind, value, pageId);
        if (!res.ok) return void toast.error(res.error);
        toast.success('Published. The site refreshes in a moment.');
      } else if (what === 'schedule') {
        const res = await saveAndSchedule(kind, value, publishAt ?? '', pageId);
        if (!res.ok)
          return void toast.error(res.error, { description: 'Your changes are saved as a draft.' });
        toast.success(`Scheduled for ${formatDateTime(res.data)}.`);
      } else {
        // Save draft and Preview both save; Preview also opens the saved draft on the site.
        const res = await saveAndPreview(kind, value, pageId, path);
        if (!res.ok) {
          tab?.close();
          if (what === 'share') preview.shared({ error: res.error });
          return void toast.error(res.error);
        }
        if (what === 'share') {
          preview.shared({ url: res.data.url });
          toast.success('Draft saved and shared from the preview tab.');
        } else if (what === 'preview') {
          if (tab) tab.location.href = res.data.url;
          else window.open(res.data.url, '_blank', 'noopener');
        } else toast.success('Draft saved. Not live yet.');
      }
      markSaved(form, value);
      if (isNew) router.replace(editHref(kind, pageId));
      else router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const form = useAppForm({
    defaultValues: initial as Row,
    validators: { onSubmit: schemaOf(kind) },
    onSubmit: async ({ value }) => {
      // The form's rules passed; a rule only a save checks (a block's own) may still fail.
      if (issues.saveIssues(value).length) return void failed(value);
      issues.clear();
      return run(value);
    },
    onSubmitInvalid: ({ value }) => failed(value)
  });

  const values = useStore(
    form.store,
    (s) => s.values as Row & { sections: SectionForm[]; seo?: Row }
  );

  // What needs fixing, once a save has failed (the fields, sections and Layers show it).
  const issues = useFormIssues({ kind, rules: schemaOf(kind), values, side: SIDE_FIELDS });

  /**
   * Takes the editor to a problem: opens its section (in the visual editor, its fields; or the
   * page's settings), selects its part of a custom section, then shows the field itself.
   */
  const reveal = (issue: Issue) => {
    const now = form.state.values as { sections: SectionForm[] };
    const section = issue.section === null ? null : now.sections[issue.section];
    if (section) setOpen(section.id);
    setPanel(section ? 'edit' : 'page');
    const part = customPartOf(issue.segments, now);
    if (part) setCustomFocus({ id: part, nonce: Date.now() });
    issues.show(issue, () => formRef.current);
  };

  /** A save that failed its rules: say how many fields and which, and go to the first. */
  const failed = (value: unknown) => {
    const found = issues.fail(value);
    if (found[0]) reveal(found[0]);
    toastIssues(found, reveal);
    if (intent.current.intent === 'share')
      preview.shared({
        error: found[0]
          ? `Fix this in the editor first: ${issueLine(found[0])}`
          : 'Some fields need fixing in the editor before this can be saved.'
      });
  };

  // The heading outline as the site will render it, live from the form.
  const pageTitle = String(values[defOf(kind).titleField ?? 'title'] ?? '');
  // Shared sections count as their template's section.
  const templateSections = useMemo(
    () => new Map((templates.data ?? []).map((t) => [t.id, t.section] as const)),
    [templates.data]
  );
  const outline = useMemo(
    () =>
      headingOutline({ title: pageTitle, sections: values.sections, templates: templateSections }),
    [pageTitle, values.sections, templateSections]
  );
  const openSection = (id: string) => {
    setOpen(id);
    requestAnimationFrame(() =>
      document
        .getElementById(`section-${id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    );
  };

  // The device preview tab (its own browser tab): what the form holds goes to it a moment after
  // each change, nothing saved. A click on a section or a custom section's part there opens it
  // here; the tab can ask for a draft link.
  const liveKind = kind as LivePreviewKind;
  const [previewDoc, setPreviewDoc] = useState(() => livePreviewDoc(liveKind, initial));
  useEffect(() => {
    const timer = window.setTimeout(
      () => setPreviewDoc(livePreviewDoc(liveKind, values)),
      PREVIEW_DEBOUNCE_MS
    );
    return () => window.clearTimeout(timer);
  }, [liveKind, values]);
  // A click on a section (or a custom section's part) in a preview: open it here.
  const selectFromPreview = (sectionId: string | null, id: string | null) => {
    const section = sectionId
      ? values.sections.find((s) => s.id.toLowerCase() === sectionId)
      : undefined;
    if (section) openSection(section.id);
    if (id) {
      setCustomFocus({ id, nonce: Date.now() });
      editingPart.current = id;
    }
    if (section) setPanel('edit');
  };
  const preview = useEditorChannel({
    kind: liveKind,
    itemKey: pageId,
    doc: previewDoc,
    onSelect: selectFromPreview,
    onShare: () => submit('share')
  });
  // The preview tab finds this tab by its name ("Editor" there brings it to the front).
  useEffect(() => {
    window.name = editorWindowName(pageId);
  }, [pageId]);
  const openPreview = () => {
    if (!focusOrOpen(previewWindowName(pageId), previewHref(liveKind, pageId)))
      toast.error('The browser blocked the preview tab: allow pop-ups for this site.');
  };

  const submit = (what: Intent | 'share', publishAt?: string) => {
    intent.current = { intent: what, publishAt };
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
    toast.success('Draft discarded. The live page is unchanged.');
    router.refresh();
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

  const remove = async () => {
    setBusy(true);
    const res = await deleteEntity(kind, pageId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Deleted.');
    router.replace(EDITABLE[kind].href);
  };

  const seo = (values.seo ?? {}) as { title?: string; description?: string; noindex?: boolean };
  const def = EDITABLE[kind];
  const mainFields = def.fields.filter((field) => !SIDE_FIELDS.has(field.name));
  const sideFields = def.fields.filter((field) => SIDE_FIELDS.has(field.name));
  const dirty = useStore(form.store, (s) => s.isDirty);

  // The sections with something to fix.
  const errorIds = new Set(
    sectionIndexes(issues.issues).flatMap((i) => values.sections[i]?.id ?? [])
  );

  // Undo and redo since this editor was loaded (each save reloads it): a step half a second after
  // the form stops changing. A step is restored field by field, so the form stays dirty.
  const [history] = useState(() => new UndoHistory<Row>(initial as Row));
  const [, setSteps] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (history.record(values)) setSteps((n) => n + 1);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [history, values]);
  const restore = (step: Row | null) => {
    if (!step) return;
    for (const [key, value] of Object.entries(step)) form.setFieldValue(key, value);
    setSteps((n) => n + 1);
  };
  const undoRedo = {
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undo: () => {
      // What was typed in the last half second is a step of its own first.
      history.record(form.state.values as Row);
      restore(history.undo());
    },
    redo: () => restore(history.redo())
  };

  // The section operations, shared by the form editor and the visual editor. The form's own
  // array helpers are typed by its values (here an open record), so it is narrowed to them.
  const ops = sectionOps(form as unknown as SectionsForm);
  const full = values.sections.length >= maxSections;

  // "Add a component": the blocks by kind, and (outside templates) the saved section templates.
  const pickerTabs: PickerTab[] = [
    {
      id: 'blocks',
      label: 'Components',
      items: BLOCK_TYPES.filter((type) => !isTemplate || type !== 'shared_section')
        .toSorted(
          (a, b) =>
            BLOCK_CATEGORIES.indexOf(BLOCK_META[a].category) -
            BLOCK_CATEGORIES.indexOf(BLOCK_META[b].category)
        )
        .map((type) => ({
          id: type,
          label: blockRegistry[type].label,
          description: BLOCK_META[type].description,
          icon: BLOCK_META[type].icon,
          color: BLOCK_META[type].color,
          group: BLOCK_META[type].category
        }))
    },
    ...(isTemplate
      ? []
      : [
          {
            id: 'templates',
            label: `Templates${templates.data?.length ? ` (${templates.data.length})` : ''}`,
            empty: 'No section templates yet. Use “Save as a template…” in a section’s ⋯ menu.',
            items: (templates.data ?? []).map((template) => {
              const type = template.section.type as BlockType;
              const meta = BLOCK_META[type] ?? BLOCK_META.custom;
              return {
                id: template.id,
                label: template.name,
                description: `A copy of this ${blockRegistry[type]?.label ?? 'section'}; edit it freely here.`,
                icon: Icons.template,
                color: meta.color
              };
            })
          }
        ])
  ];
  /** The section a pick in "Add a component" stands for: a new block, or a template's copy. */
  const sectionFromPick = (tab: string, id: string): SectionForm | undefined => {
    if (tab === 'templates') {
      const template = templates.data?.find((t) => t.id === id);
      return template ? toSectionForms([copySection(template.section)])[0] : undefined;
    }
    return isBlockType(id) ? newSection(id) : undefined;
  };

  /** The form editor's add: at the end, opened and scrolled to. */
  const addSection = (section: SectionForm | undefined) => {
    if (!section) return;
    ops.insert(section);
    setOpen(section.id);
    requestAnimationFrame(() =>
      document
        .getElementById(`section-${section.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    );
  };

  /** A section's fields: Content (a custom section's builder) and Design. */
  const sectionEditor = (section: SectionForm, i: number) => {
    const blockDef = blockRegistry[section.type];
    return (
      <SectionTabs
        at={`sections[${i}].data`}
        content={
          section.type === 'custom' ? (
            <CustomBuilder
              form={form}
              name={`sections[${i}].data`}
              fields={contentFields(blockDef.fields, true)}
              focus={customFocus}
              onSelect={(id) => {
                editingPart.current = id;
                writePlace(placeKey, { open, part: id, visual });
                if (id) preview.reveal(id);
              }}
            />
          ) : (
            <FieldsRenderer
              form={form}
              fields={contentFields(blockDef.fields)}
              prefix={`sections[${i}].data.`}
            />
          )
        }
        design={
          <DesignFields
            form={form}
            fields={blockDef.fields}
            prefix={`sections[${i}].data.`}
            custom={section.type === 'custom'}
          />
        }
      />
    );
  };

  /** The "Save as a template" name box, under the section being saved as one. */
  const templateRow = (section: SectionForm) =>
    templating?.id === section.id ? (
      <div className='flex flex-wrap items-center gap-2 border-t px-3 py-2'>
        <label htmlFor={`template-name-${section.id}`} className='text-sm'>
          Template name
        </label>
        <input
          id={`template-name-${section.id}`}
          className='border-input bg-background h-8 min-w-48 flex-1 rounded-md border px-2 text-sm'
          maxLength={80}
          value={templating.name}
          onChange={(e) => setTemplating({ id: section.id, name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (templating.name.trim()) void saveAsTemplate(section, templating.name);
            }
          }}
        />
        <Button
          type='button'
          size='sm'
          disabled={!templating.name.trim()}
          onClick={() => void saveAsTemplate(section, templating.name)}
        >
          Save template
        </Button>
        <Button type='button' size='sm' variant='ghost' onClick={() => setTemplating(null)}>
          Cancel
        </Button>
      </div>
    ) : null;

  const canTemplate = (section: SectionForm) => !isTemplate && section.type !== 'shared_section';
  const askDelete = (index: number) => {
    const section = values.sections[index];
    if (section) setDeleting({ index, label: blockRegistry[section.type].label });
  };

  // The visual editor's hands on the sections.
  const visualActions: VisualActions = {
    add: (tab, id, after) => {
      const section = sectionFromPick(tab, id);
      if (!section || full) return null;
      ops.insert(section, after);
      return section.id;
    },
    move: (from, to) => void ops.move(from, to),
    toggleHidden: ops.toggleHidden,
    duplicate: (index) => (full ? null : (ops.duplicate(index)?.id ?? null)),
    remove: askDelete,
    saveAsTemplate: isTemplate
      ? undefined
      : (index) => {
          const section = values.sections[index];
          if (section && canTemplate(section))
            setTemplating({ id: section.id, name: blockRegistry[section.type].label });
        }
  };

  const pageSettings = (
    <>
      {mainFields.length ? <FieldsRenderer form={form} fields={mainFields} /> : null}
      {sideFields.length ? (
        <section className='grid gap-4'>
          <h2 className='text-sm font-semibold'>
            {sidePanelTitle(sideFields.map((field) => field.name))}
          </h2>
          <SlugNotice current={values.slug} live={liveSlug} prefix={slugPrefix} />
          <FieldsRenderer form={form} fields={sideFields} />
        </section>
      ) : null}
    </>
  );

  const header = (compact: boolean, extra: { tools?: ReactNode; lead?: ReactNode } = {}) => (
    <EditorHeader
      back={{ href: def.href, label: def.label }}
      title={pageTitle}
      isLive={isLive}
      draft={draft}
      dirty={dirty}
      compact={compact}
      lead={extra.lead}
      tools={
        <>
          <IssuesButton issues={issues.issues} onShow={reveal} />
          {extra.tools ?? <UndoRedo steps={undoRedo} />}
          {extra.tools ? null : siteUrl ? (
            <>
              <Button
                type='button'
                variant='outline'
                size='sm'
                className='hidden lg:inline-flex'
                onClick={() => {
                  setVisual(true);
                  setPanel(open ? 'edit' : 'layers');
                }}
                title='Edit beside the live page, full screen'
              >
                <Icons.visualEditor className='size-4' aria-hidden='true' />
                Visual editor
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={openPreview}
                title='Open the page on phone, tablet, laptop and desktop in a new tab'
              >
                <Icons.eye className='size-4' aria-hidden='true' />
                Preview
              </Button>
            </>
          ) : null}
        </>
      }
      actions={{
        busy,
        onSave: () => submit('draft'),
        onPublish: () => submit('publish'),
        onSchedule: (at) => submit('schedule', at),
        onPreviewDraft: siteUrl ? () => submit('preview') : undefined,
        onUnschedule: draft?.status === 'scheduled' ? () => void unschedule() : undefined,
        onDiscard: draft ? () => void discard() : undefined,
        onDelete: isLive ? () => void remove() : undefined
      }}
    />
  );

  // Asks before a section is deleted, in either editor.
  const deleteDialog = (
    <ConfirmDialog
      open={deleting !== null}
      onOpenChange={(next) => {
        if (!next) setDeleting(null);
      }}
      title={`Delete section ${(deleting?.index ?? 0) + 1}?`}
      confirmLabel='Delete section'
      danger
      onConfirm={() => {
        if (deleting) {
          const gone = values.sections[deleting.index]?.id;
          ops.remove(deleting.index);
          if (gone && gone === open) setOpen(null);
        }
        setDeleting(null);
      }}
    >
      The {deleting?.label ?? 'section'} and everything in it is removed from the page. Nothing is
      saved until you press Save.
    </ConfirmDialog>
  );

  const onFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit('draft');
  };

  if (visual && siteUrl)
    return createPortal(
      <FormIssuesContext.Provider value={issues.context}>
        <form
          ref={formRef}
          noValidate
          onSubmit={onFormSubmit}
          aria-label='Visual editor'
          className='bg-background fixed inset-0 z-30 flex flex-col'
        >
          <VisualEditor
            header={({ tools, lead }) => header(true, { tools, lead })}
            kind={liveKind}
            itemKey={pageId}
            siteUrl={siteUrl}
            doc={previewDoc}
            sections={values.sections}
            maxSections={maxSections}
            selected={open}
            panel={panel}
            onPanel={setPanel}
            onSelect={setOpen}
            onCanvasPick={selectFromPreview}
            pickerTabs={pickerTabs}
            actions={visualActions}
            renderSection={(index) => {
              const section = values.sections[index]!;
              return (
                <>
                  {templateRow(section) ? (
                    <div className='-mx-4 mb-3'>{templateRow(section)}</div>
                  ) : null}
                  {sectionEditor(section, index)}
                </>
              );
            }}
            pageSettings={pageSettings}
            errors={errorIds}
            history={undoRedo}
            onExit={() => setVisual(false)}
            onOpenPreview={openPreview}
          />
          {deleteDialog}
        </form>
      </FormIssuesContext.Provider>,
      document.body
    );

  return (
    <FormIssuesContext.Provider value={issues.context}>
      <form ref={formRef} noValidate onSubmit={onFormSubmit}>
        <EditorLayout
          header={header(false)}
          panel={
            <>
              <EntryCard isLive={isLive} draft={draft}>
                <div className='flex flex-wrap gap-x-4 gap-y-1 text-xs'>
                  {siteUrl && livePath ? (
                    <a
                      className='text-primary inline-flex items-center gap-1 hover:underline'
                      href={new URL(livePath, siteUrl).toString()}
                      target='_blank'
                      rel='noopener noreferrer'
                    >
                      <Icons.openExternal className='size-3.5' aria-hidden='true' />
                      View on the site
                    </a>
                  ) : null}
                  {!isNew ? (
                    <a
                      className='text-primary inline-flex items-center gap-1 hover:underline'
                      href='#history'
                    >
                      <Icons.history className='size-3.5' aria-hidden='true' />
                      Version history
                    </a>
                  ) : null}
                </div>
              </EntryCard>
              {sideFields.length ? (
                <PanelCard title={sidePanelTitle(sideFields.map((field) => field.name))}>
                  <SlugNotice current={values.slug} live={liveSlug} prefix={slugPrefix} />
                  <FieldsRenderer form={form} fields={sideFields} />
                  {siteUrl && !isTemplate && (
                    <SerpPreview
                      pageTitle={pageTitle}
                      seoTitle={seo.title || null}
                      description={seo.description || null}
                      path={publicPathOf(kind, values) ?? '/'}
                      siteUrl={siteUrl}
                      siteName={siteName}
                      template={titleTemplate}
                      noindex={seo.noindex === true}
                    />
                  )}
                </PanelCard>
              ) : null}
              {!isTemplate ? <OutlinePanel outline={outline} onPick={openSection} /> : null}
              {!isNew && (
                <div id='history' className='scroll-mt-40'>
                  <HistoryPanel kind={kind} entityKey={pageId} />
                </div>
              )}
            </>
          }
        >
          {mainFields.length ? (
            <PanelCard title='Content'>
              <FieldsRenderer form={form} fields={mainFields} />
            </PanelCard>
          ) : null}
          <form.Field
            name='sections'
            mode='array'
            children={(field: AnyField) => {
              const sections: SectionForm[] = field.state.value ?? [];
              return (
                <section aria-labelledby='sections-title' className='grid gap-3'>
                  <div className='flex flex-wrap items-end justify-between gap-2'>
                    <h2 id='sections-title' className='text-base font-semibold'>
                      Sections{' '}
                      <span className='text-muted-foreground text-sm font-normal'>
                        ({sections.length} of {maxSections})
                      </span>
                    </h2>
                  </div>
                  {sections.length > 0 ? (
                    <ol className='grid gap-2'>
                      {sections.map((section, i) => {
                        const blockDef = blockRegistry[section.type];
                        const expanded = open === section.id;
                        return (
                          <SectionCard
                            key={section.id}
                            id={section.id}
                            index={i}
                            count={sections.length}
                            label={blockDef.label}
                            meta={BLOCK_META[section.type]}
                            summary={sectionSummary(section.type, section.data)}
                            chips={designChips(section.type, section.data)}
                            hidden={section.hidden}
                            invalid={errorIds.has(section.id)}
                            expanded={expanded}
                            dragging={dragFrom === i}
                            canDuplicate={!full}
                            onToggle={() => setOpen(expanded ? null : section.id)}
                            onMove={(to) => ops.move(i, to)}
                            onToggleHidden={() => ops.toggleHidden(i)}
                            onDuplicate={() => {
                              const copy = ops.duplicate(i);
                              if (copy) setOpen(copy.id);
                            }}
                            onDelete={() => askDelete(i)}
                            onSaveAsTemplate={
                              canTemplate(section)
                                ? () => setTemplating({ id: section.id, name: blockDef.label })
                                : undefined
                            }
                            onDragStart={() => setDragFrom(i)}
                            onDragEnd={() => setDragFrom(null)}
                            onDragOver={(e) => {
                              if (dragFrom !== null) e.preventDefault();
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (dragFrom !== null && dragFrom !== i) ops.move(dragFrom, i);
                              setDragFrom(null);
                            }}
                            extra={templateRow(section)}
                          >
                            {sectionEditor(section, i)}
                          </SectionCard>
                        );
                      })}
                    </ol>
                  ) : null}
                  <button
                    type='button'
                    disabled={full}
                    onClick={() => setPicking(true)}
                    className='text-muted-foreground hover:border-primary/60 hover:text-foreground hover:bg-accent/30 flex items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50'
                  >
                    <Icons.plusCircle className='size-5' aria-hidden='true' />
                    {full
                      ? `This ${isTemplate ? 'template' : 'page'} is full (${maxSections} sections)`
                      : sections.length === 0
                        ? isTemplate
                          ? 'Add the component this template holds'
                          : 'Add the first component'
                        : 'Add a component'}
                  </button>
                  <ComponentPicker
                    open={picking}
                    onOpenChange={setPicking}
                    title='Add a component'
                    tabs={pickerTabs}
                    onPick={(tab, id) => addSection(sectionFromPick(tab, id))}
                  />
                </section>
              );
            }}
          />
        </EditorLayout>
        {deleteDialog}
      </form>
    </FormIssuesContext.Provider>
  );
}
