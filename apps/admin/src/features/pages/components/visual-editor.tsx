'use client';

import { blockRegistry } from '@ephoenix/content';
import type { LivePreviewDoc, LivePreviewKind } from '@ephoenix/content/live-preview';
import { useState, type ReactNode } from 'react';
import { IconTile } from '@/components/app/icon-tile';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PickerBody, type PickerTab } from '@/features/editor/component-picker';
import { UndoRedo, type UndoRedoSteps } from '@/features/editor/undo-redo';
import { cn } from '@/lib/utils';
import { BLOCK_META, sectionSummary } from '../block-meta';
import type { SectionForm } from '../section-ops';
import { CANVAS_DEVICES, isCanvasDevice, type CanvasDevice } from '../visual';
import { VisualCanvas, type CanvasTarget } from './visual-canvas';

/** The side panel's tabs. */
export type VisualPanel = 'add' | 'edit' | 'layers' | 'page';

const DEVICE_ICONS: Record<CanvasDevice, (typeof Icons)[keyof typeof Icons]> = {
  desktop: Icons.deviceDesktop,
  laptop: Icons.deviceLaptop,
  tablet: Icons.deviceTablet,
  phone: Icons.devicePhone
};

/** What the visual editor can do to the page's sections (the builder's own operations). */
export interface VisualActions {
  /** Adds what was picked in the Add panel after the selected section; the new section's id. */
  add: (tab: string, id: string, after: string | null) => string | null;
  move: (from: number, to: number) => void;
  toggleHidden: (index: number) => void;
  duplicate: (index: number) => string | null;
  /** Asks first (the builder's confirm dialog). */
  remove: (index: number) => void;
  /** Absent for sections that cannot be templates. */
  saveAsTemplate?: (index: number) => void;
}

/**
 * The visual editor: the whole screen, with the editor's top bar (Exit, the title and status,
 * the device, Preview, Save and Publish), a side panel and the page itself on a canvas. The panel
 * has the components to add (after the selected section), the selected section's fields (the
 * same Content and Design tabs as the form editor), the page's sections as layers (select,
 * reorder by dragging, Alt+↑/↓ or the arrows) and the page's own settings. A click on a section
 * on the canvas selects it, and the selection is outlined there. Undo and Redo (also Ctrl/⌘+Z and
 * Shift+Ctrl/⌘+Z outside text fields) step through the changes since the last save. It edits the
 * builder's form, so saving, publishing, the unsaved-changes guard and Ctrl/⌘+S work as in the
 * form editor.
 */
export function VisualEditor({
  header,
  kind,
  itemKey,
  siteUrl,
  doc,
  sections,
  maxSections,
  selected,
  panel,
  onPanel,
  onSelect,
  onCanvasPick,
  pickerTabs,
  actions,
  renderSection,
  pageSettings,
  errors,
  history,
  onExit,
  onOpenPreview
}: {
  /** The top bar, given its tools and its lead (Exit). */
  header: (parts: { tools: ReactNode; lead: ReactNode }) => ReactNode;
  kind: LivePreviewKind;
  itemKey: string;
  siteUrl: string;
  doc: LivePreviewDoc;
  sections: SectionForm[];
  maxSections: number;
  selected: string | null;
  panel: VisualPanel;
  onPanel: (panel: VisualPanel) => void;
  onSelect: (id: string | null) => void;
  /** A click on the canvas: the builder selects that section (and a custom section's part). */
  onCanvasPick: (sectionId: string | null, partId: string | null) => void;
  pickerTabs: PickerTab[];
  actions: VisualActions;
  /** The selected section's fields (Content and Design), by its index. */
  renderSection: (index: number) => ReactNode;
  pageSettings: ReactNode;
  /** The ids of the sections with a field that needs fixing. */
  errors: ReadonlySet<string>;
  history: UndoRedoSteps;
  onExit: () => void;
  onOpenPreview: () => void;
}) {
  const [device, setDevice] = useState<CanvasDevice>('desktop');
  const [target, setTarget] = useState<CanvasTarget | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const index = sections.findIndex((section) => section.id === selected);
  const full = sections.length >= maxSections;

  /** Selects a section from the panel, opens its fields and brings it into view on the canvas. */
  const choose = (id: string | null) => {
    onSelect(id);
    if (!id) return;
    onPanel('edit');
    setTarget({ id, nonce: Date.now() });
  };

  const tools = (
    <>
      <UndoRedo steps={history} />
      <ToggleGroup
        aria-label='Device'
        variant='outline'
        size='sm'
        spacing={0}
        value={[device]}
        onValueChange={(next) => {
          const value = next.find((v) => v !== device) ?? next[0];
          if (isCanvasDevice(value)) setDevice(value);
        }}
      >
        {CANVAS_DEVICES.map((d) => {
          const Icon = DEVICE_ICONS[d.name];
          return (
            <ToggleGroupItem key={d.name} value={d.name} aria-label={d.label} title={d.label}>
              <Icon className='size-4' aria-hidden='true' />
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
      <Button
        type='button'
        variant='outline'
        size='sm'
        onClick={onOpenPreview}
        title='Open the page on phone, tablet, laptop and desktop in a new tab'
      >
        <Icons.eye className='size-4' aria-hidden='true' />
        Preview
      </Button>
    </>
  );
  const lead = (
    <Button
      type='button'
      variant='ghost'
      size='sm'
      onClick={onExit}
      title='Back to the form editor (your changes stay)'
    >
      <Icons.chevronLeft className='size-4' aria-hidden='true' />
      Exit
    </Button>
  );

  return (
    <>
      {header({ tools, lead })}
      <div className='flex min-h-0 flex-1'>
        <aside
          aria-label='Editor panel'
          className='bg-background flex w-[380px] shrink-0 flex-col border-r'
        >
          <Tabs
            value={panel}
            onValueChange={(value) => onPanel(value as VisualPanel)}
            className='flex min-h-0 flex-1 flex-col'
          >
            <div className='shrink-0 px-3 pt-2'>
              <TabsList className='w-full'>
                <TabsTrigger value='add'>Add</TabsTrigger>
                <TabsTrigger value='edit'>Edit</TabsTrigger>
                <TabsTrigger value='layers'>Layers ({sections.length})</TabsTrigger>
                <TabsTrigger value='page'>Page</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent
              value='add'
              className='grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4'
            >
              {full ? (
                <p className='text-muted-foreground text-sm'>
                  This page is full ({maxSections} sections). Remove one to add another.
                </p>
              ) : (
                <>
                  <p className='text-muted-foreground text-xs'>
                    {index >= 0
                      ? `Adds after section ${index + 1}, ${blockRegistry[sections[index]!.type].label}.`
                      : 'Adds at the end of the page.'}
                  </p>
                  <PickerBody
                    tabs={pickerTabs}
                    narrow
                    onPick={(tab, id) => choose(actions.add(tab, id, selected))}
                  />
                </>
              )}
            </TabsContent>

            <TabsContent value='edit' className='min-h-0 flex-1 overflow-y-auto p-4'>
              {index >= 0 ? (
                <SectionHead
                  section={sections[index]!}
                  index={index}
                  count={sections.length}
                  full={full}
                  actions={actions}
                  onSelect={choose}
                />
              ) : null}
              {index >= 0 ? (
                <div className='pt-3' data-field={`sections[${index}]`}>
                  {renderSection(index)}
                </div>
              ) : (
                <div className='text-muted-foreground grid gap-3 py-10 text-center text-sm'>
                  <p>Click a section on the page, or pick one in Layers, to edit it here.</p>
                  <p>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      onClick={() => onPanel('add')}
                    >
                      <Icons.plusCircle className='size-4' aria-hidden='true' />
                      Add a component
                    </Button>
                  </p>
                </div>
              )}
            </TabsContent>

            <TabsContent value='layers' className='min-h-0 flex-1 overflow-y-auto p-2'>
              {sections.length ? (
                <ol className='grid gap-1'>
                  {sections.map((section, i) => {
                    const meta = BLOCK_META[section.type];
                    const summary = sectionSummary(section.type, section.data);
                    const current = section.id === selected;
                    const failing = errors.has(section.id);
                    return (
                      // Dragging is the mouse's way to reorder; the arrows and Alt+↑/↓ are the keyboard's.
                      // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
                      <li
                        key={section.id}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.effectAllowed = 'move';
                          setDragFrom(i);
                        }}
                        onDragEnd={() => setDragFrom(null)}
                        onDragOver={(event) => {
                          if (dragFrom !== null) event.preventDefault();
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          if (dragFrom !== null && dragFrom !== i) actions.move(dragFrom, i);
                          setDragFrom(null);
                        }}
                        className={cn(
                          'group flex items-center gap-1 rounded-md border border-transparent pr-1',
                          current ? 'border-primary/50 bg-primary/5' : 'hover:bg-accent/50',
                          failing && 'border-destructive/50 bg-destructive/5',
                          dragFrom === i && 'opacity-50'
                        )}
                      >
                        <Icons.gripVertical
                          className='text-muted-foreground/60 size-4 shrink-0 cursor-grab'
                          aria-hidden='true'
                        />
                        <button
                          type='button'
                          aria-current={current || undefined}
                          aria-keyshortcuts='Alt+ArrowUp Alt+ArrowDown'
                          onClick={() => choose(section.id)}
                          onKeyDown={(event) => {
                            if (!event.altKey) return;
                            const to =
                              event.key === 'ArrowUp'
                                ? i - 1
                                : event.key === 'ArrowDown'
                                  ? i + 1
                                  : null;
                            if (to === null) return;
                            event.preventDefault();
                            actions.move(i, to);
                          }}
                          className='flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left focus-visible:outline-none'
                        >
                          <span className='text-muted-foreground w-5 shrink-0 text-right text-xs tabular-nums'>
                            {i + 1}
                          </span>
                          <IconTile
                            size='sm'
                            color={meta.color}
                            icon={<meta.icon className='size-3.5' />}
                          />
                          <span className='grid min-w-0'>
                            <span
                              className={cn(
                                'truncate text-sm font-medium',
                                section.hidden && 'text-muted-foreground line-through'
                              )}
                            >
                              {blockRegistry[section.type].label}
                            </span>
                            {summary ? (
                              <span className='text-muted-foreground truncate text-xs'>
                                {summary}
                              </span>
                            ) : null}
                          </span>
                          {failing ? (
                            <span className='text-destructive ml-auto flex shrink-0 items-center gap-1 text-[11px] font-medium'>
                              <Icons.alertCircle className='size-3.5' aria-hidden='true' />
                              Needs fixing
                            </span>
                          ) : section.hidden ? (
                            <span className='text-muted-foreground ml-auto text-[11px]'>
                              Hidden
                            </span>
                          ) : null}
                        </button>
                        <span className='flex shrink-0 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100'>
                          <Button
                            type='button'
                            variant='ghost'
                            size='icon-xs'
                            disabled={i === 0}
                            aria-label={`Move section ${i + 1} up`}
                            onClick={() => actions.move(i, i - 1)}
                          >
                            <Icons.arrowUp aria-hidden='true' />
                          </Button>
                          <Button
                            type='button'
                            variant='ghost'
                            size='icon-xs'
                            disabled={i === sections.length - 1}
                            aria-label={`Move section ${i + 1} down`}
                            onClick={() => actions.move(i, i + 1)}
                          >
                            <Icons.arrowDown aria-hidden='true' />
                          </Button>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className='text-muted-foreground px-2 py-10 text-center text-sm'>
                  No sections yet. Add the first one from Add.
                </p>
              )}
            </TabsContent>

            <TabsContent
              value='page'
              className='grid min-h-0 flex-1 content-start gap-5 overflow-y-auto p-4'
            >
              {pageSettings}
            </TabsContent>
          </Tabs>
        </aside>
        <VisualCanvas
          kind={kind}
          itemKey={itemKey}
          siteUrl={siteUrl}
          doc={doc}
          device={device}
          target={target}
          selected={selected}
          onPick={(sectionId, partId) => {
            onCanvasPick(sectionId, partId);
            onPanel('edit');
          }}
        />
      </div>
    </>
  );
}

/** The selected section's name and place, and what can be done to it. */
function SectionHead({
  section,
  index,
  count,
  full,
  actions,
  onSelect
}: {
  section: SectionForm;
  index: number;
  count: number;
  full: boolean;
  actions: VisualActions;
  onSelect: (id: string | null) => void;
}) {
  const meta = BLOCK_META[section.type];
  const label = blockRegistry[section.type].label;
  return (
    <div className='grid gap-2 border-b pb-3'>
      <div className='flex items-center gap-2'>
        <IconTile color={meta.color} icon={<meta.icon className='size-4' />} />
        <div className='grid min-w-0'>
          <h2 className='truncate text-sm font-semibold'>{label}</h2>
          <p className='text-muted-foreground text-xs'>
            Section {index + 1} of {count}
            {section.hidden ? ' · hidden' : ''}
          </p>
        </div>
      </div>
      <div className='flex flex-wrap gap-1'>
        <Button
          type='button'
          variant='outline'
          size='icon-sm'
          disabled={index === 0}
          aria-label='Move up'
          title='Move up'
          onClick={() => actions.move(index, index - 1)}
        >
          <Icons.arrowUp aria-hidden='true' />
        </Button>
        <Button
          type='button'
          variant='outline'
          size='icon-sm'
          disabled={index === count - 1}
          aria-label='Move down'
          title='Move down'
          onClick={() => actions.move(index, index + 1)}
        >
          <Icons.arrowDown aria-hidden='true' />
        </Button>
        <Button
          type='button'
          variant='outline'
          size='icon-sm'
          aria-pressed={section.hidden}
          aria-label={section.hidden ? 'Show on the page' : 'Hide from the page'}
          title={section.hidden ? 'Show on the page' : 'Hide from the page'}
          onClick={() => actions.toggleHidden(index)}
        >
          {section.hidden ? <Icons.eyeOff aria-hidden='true' /> : <Icons.eye aria-hidden='true' />}
        </Button>
        <Button
          type='button'
          variant='outline'
          size='icon-sm'
          disabled={full}
          aria-label='Duplicate'
          title='Duplicate'
          onClick={() => onSelect(actions.duplicate(index))}
        >
          <Icons.copy aria-hidden='true' />
        </Button>
        {actions.saveAsTemplate ? (
          <Button
            type='button'
            variant='outline'
            size='icon-sm'
            aria-label='Save as a template'
            title='Save as a template'
            onClick={() => actions.saveAsTemplate?.(index)}
          >
            <Icons.template aria-hidden='true' />
          </Button>
        ) : null}
        <Button
          type='button'
          variant='outline'
          size='icon-sm'
          className='text-destructive ml-auto'
          aria-label='Delete'
          title='Delete'
          onClick={() => actions.remove(index)}
        >
          <Icons.trash aria-hidden='true' />
        </Button>
      </div>
    </div>
  );
}
