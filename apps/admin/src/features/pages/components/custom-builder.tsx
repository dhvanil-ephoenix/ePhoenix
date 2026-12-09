'use client';

import type { FieldDef } from '@ephoenix/content/fields';
import {
  CUSTOM_LIMITS,
  CUSTOM_SECTION_FIELDS,
  ELEMENT_TYPES,
  ELEMENTS,
  elementFields,
  richTextToPlain,
  ROW_FIELDS,
  ROW_LAYOUT_KEYS,
  ROW_LAYOUT_LABELS,
  type ElementType,
  type RowLayout
} from '@ephoenix/content';
import { schemaFor } from '@ephoenix/content/fields';
import { useEffect, useId, useRef, useState } from 'react';
import { FieldsRenderer } from '@/components/forms/fields-renderer';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ComponentPicker } from '@/features/editor/component-picker';
import { cn } from '@/lib/utils';
import { ELEMENT_META } from '../block-meta';
import {
  addElement,
  addRow,
  duplicateElement,
  duplicateRow,
  findElement,
  moveElement,
  moveRow,
  removeElement,
  removeRow,
  setLayout,
  type FormElement,
  type FormRow,
  type Loc
} from '../custom-tree';

// The page form is descriptor-driven (see fields-renderer.tsx).
// oxlint-disable-next-line typescript/no-explicit-any -- dynamic, descriptor-driven form
type DynamicForm = any;

/** Column widths of each layout, as the site draws them (styles/halyard/custom.css). */
const GRID: Record<RowLayout, string> = {
  '1': '1fr',
  '1-1': '1fr 1fr',
  '2-1': '2fr 1fr',
  '1-2': '1fr 2fr',
  '1-1-1': '1fr 1fr 1fr',
  '1-2-1': '1fr 2fr 1fr',
  '1-1-1-1': '1fr 1fr 1fr 1fr'
};

const elementSchemas = new Map<ElementType, ReturnType<typeof schemaFor>>();
/** Whether an element's form values are complete (its chip is marked when not). */
function isValid(el: FormElement): boolean {
  let schema = elementSchemas.get(el.type);
  if (!schema) {
    schema = schemaFor(elementFields(el.type));
    elementSchemas.set(el.type, schema);
  }
  return schema.safeParse(el).success;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** A few words that tell an element apart in the structure. */
export function summary(el: FormElement): string {
  switch (el.type) {
    case 'heading':
    case 'eyebrow':
    case 'quote':
      return text(el.text);
    case 'text':
      return richTextToPlain(el.body, 60);
    case 'image':
      return text(el.caption) || (el.image ? 'Photo chosen' : 'No photo yet');
    case 'button':
      return text(el.label);
    case 'list':
      return Array.isArray(el.items) ? `${el.items.length} item(s)` : '';
    case 'stat':
      return [text(el.value), text(el.label)].filter(Boolean).join(' · ');
    case 'video':
    case 'embed':
      return text(el.title) || text(el.url);
    case 'arrow':
      return `Points ${text(el.direction) || 'right'}`;
    case 'spacer':
      return `Size ${text(el.size).toUpperCase() || 'M'}`;
    case 'cards':
      return Array.isArray(el.items) ? `${el.items.length} card(s)` : '';
    case 'divider':
      return '';
  }
}

type Selection = { kind: 'row'; id: string } | { kind: 'element'; id: string } | null;
type Drag = { from: Loc } | null;

/**
 * The custom section editor inside the page builder: its look, its rows (each drawn with its
 * columns' real proportions, elements as chips that drag within and between columns) and an
 * inspector with the selected element's or row's fields. Every change goes to the page form,
 * which validates and saves it like any other section.
 */
export function CustomBuilder({
  form,
  name,
  fields = CUSTOM_SECTION_FIELDS,
  focus,
  onSelect
}: {
  form: DynamicForm;
  /** The section's data path in the page form, e.g. `sections[2].data`. */
  name: string;
  /** The section-level fields to show above the rows (by default all of them). */
  fields?: FieldDef[];
  /**
   * A row or element to select from outside (a click in the preview, a field that failed); the
   * nonce makes the same part selectable twice.
   */
  focus?: { id: string; nonce: number } | null;
  /** Told the selected row's or element's id (or null), so the preview can show it. */
  onSelect?: (id: string | null) => void;
}) {
  const [selected, setSelectedState] = useState<Selection>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const setSelected = (next: Selection) => {
    setSelectedState(next);
    onSelect?.(next?.id ?? null);
  };
  const [drag, setDrag] = useState<Drag>(null);
  const [addLayout, setAddLayout] = useState<RowLayout>('1-1');
  // The column the element picker adds to.
  const [pickingFor, setPickingFor] = useState<{ row: number; column: number } | null>(null);
  const addLayoutId = useId();

  useEffect(() => {
    if (!focus) return;
    const rows: FormRow[] = form.getFieldValue(`${name}.rows`) ?? [];
    const isRow = rows.some((row) => row.id === focus.id);
    const isElement = findElement(rows, focus.id) !== null;
    if (!isRow && !isElement) return;
    setSelectedState({ kind: isRow ? 'row' : 'element', id: focus.id });
    // Bring the inspector into view once it has rendered.
    requestAnimationFrame(() =>
      rootRef.current
        ?.querySelector('[data-inspector]')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    );
    // Only when asked from outside; the form and name are stable for a section.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  return (
    <div ref={rootRef} className='grid gap-5'>
      {fields.length ? <FieldsRenderer form={form} fields={fields} prefix={`${name}.`} /> : null}

      <form.Field
        name={`${name}.rows`}
        mode='array'
        children={(field: DynamicForm) => {
          const rows: FormRow[] = field.state.value ?? [];
          const setRows = (next: FormRow[]) => field.handleChange(next);
          const elementCount = rows.reduce(
            (sum, row) => sum + row.columns.reduce((n, column) => n + column.elements.length, 0),
            0
          );
          const loc = selected?.kind === 'element' ? findElement(rows, selected.id) : null;
          const rowIndex =
            selected?.kind === 'row' ? rows.findIndex((row) => row.id === selected.id) : -1;
          const element = loc ? rows[loc.row]?.columns[loc.column]?.elements[loc.index] : null;

          const add = (row: number, column: number, type: ElementType) => {
            const result = addElement(rows, row, column, type);
            setRows(result.rows);
            setSelected({ kind: 'element', id: result.id });
          };
          const dropOn = (to: Loc) => {
            if (!drag) return;
            setRows(moveElement(rows, drag.from, to));
            setDrag(null);
          };

          return (
            <section aria-label='Rows and elements' className='grid gap-3'>
              <ComponentPicker
                open={pickingFor !== null}
                onOpenChange={(next) => {
                  if (!next) setPickingFor(null);
                }}
                title={
                  pickingFor
                    ? `Add an element to row ${pickingFor.row + 1}, column ${pickingFor.column + 1}`
                    : 'Add an element'
                }
                tabs={[
                  {
                    id: 'elements',
                    label: 'Elements',
                    items: ELEMENT_TYPES.map((type) => ({
                      id: type,
                      label: ELEMENTS[type].label,
                      description: ELEMENT_META[type].description,
                      icon: ELEMENT_META[type].icon,
                      color: ELEMENT_META[type].color
                    }))
                  }
                ]}
                onPick={(_tab, id) => {
                  if (pickingFor) add(pickingFor.row, pickingFor.column, id as ElementType);
                }}
              />
              <div className='flex flex-wrap items-end justify-between gap-2'>
                <h3 className='text-sm font-medium'>
                  Rows{' '}
                  <span className='text-muted-foreground font-normal'>
                    ({rows.length} of {CUSTOM_LIMITS.rows} · {elementCount} of{' '}
                    {CUSTOM_LIMITS.elements} elements)
                  </span>
                </h3>
                <div className='flex items-center gap-2'>
                  <label htmlFor={addLayoutId} className='text-sm'>
                    New row
                  </label>
                  <select
                    id={addLayoutId}
                    className='border-input bg-background h-8 rounded-md border px-2 text-sm'
                    value={addLayout}
                    onChange={(e) => setAddLayout(e.target.value as RowLayout)}
                  >
                    {ROW_LAYOUT_KEYS.map((layout) => (
                      <option key={layout} value={layout}>
                        {ROW_LAYOUT_LABELS[layout]}
                      </option>
                    ))}
                  </select>
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    disabled={rows.length >= CUSTOM_LIMITS.rows}
                    onClick={() => {
                      const next = addRow(rows, addLayout);
                      setRows(next);
                      setSelected({ kind: 'row', id: next.at(-1)!.id });
                    }}
                  >
                    Add row
                  </Button>
                </div>
              </div>

              {rows.length === 0 && (
                <p className='text-muted-foreground rounded-md border border-dashed p-5 text-center text-sm'>
                  Empty so far. Pick a layout above and add a row, then add elements to its columns.
                </p>
              )}

              <ol className='grid gap-3'>
                {rows.map((row, r) => (
                  <li
                    key={row.id}
                    className={cn(
                      'rounded-md border',
                      selected?.kind === 'row' && selected.id === row.id && 'ring-primary ring-2'
                    )}
                  >
                    <div className='bg-muted/40 flex flex-wrap items-center gap-1 border-b px-2 py-1.5'>
                      <button
                        type='button'
                        className='mr-auto text-left text-xs font-medium'
                        onClick={() => setSelected({ kind: 'row', id: row.id })}
                      >
                        Row {r + 1} · {ROW_LAYOUT_LABELS[row.layout]}
                      </button>
                      <select
                        aria-label={`Row ${r + 1} layout`}
                        className='border-input bg-background h-7 rounded-md border px-1.5 text-xs'
                        value={row.layout}
                        onChange={(e) => setRows(setLayout(rows, r, e.target.value as RowLayout))}
                      >
                        {ROW_LAYOUT_KEYS.map((layout) => (
                          <option key={layout} value={layout}>
                            {ROW_LAYOUT_LABELS[layout]}
                          </option>
                        ))}
                      </select>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={`Row ${r + 1} settings`}
                        onClick={() => setSelected({ kind: 'row', id: row.id })}
                      >
                        <Icons.settings className='size-4' aria-hidden='true' />
                      </Button>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={`Move row ${r + 1} up`}
                        disabled={r === 0}
                        onClick={() => setRows(moveRow(rows, r, r - 1))}
                      >
                        <Icons.arrowUp className='size-4' aria-hidden='true' />
                      </Button>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={`Move row ${r + 1} down`}
                        disabled={r === rows.length - 1}
                        onClick={() => setRows(moveRow(rows, r, r + 1))}
                      >
                        <Icons.arrowDown className='size-4' aria-hidden='true' />
                      </Button>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={`Duplicate row ${r + 1}`}
                        disabled={rows.length >= CUSTOM_LIMITS.rows}
                        onClick={() => setRows(duplicateRow(rows, r))}
                      >
                        <Icons.copy className='size-4' aria-hidden='true' />
                      </Button>
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={`Delete row ${r + 1}`}
                        onClick={() => {
                          setRows(removeRow(rows, r));
                          setSelected(null);
                        }}
                      >
                        <Icons.trash className='size-4' aria-hidden='true' />
                      </Button>
                    </div>

                    <div
                      className='grid gap-2 p-2'
                      style={{ gridTemplateColumns: GRID[row.layout] }}
                    >
                      {row.columns.map((column, c) => (
                        <div
                          key={column.id}
                          className={cn(
                            'grid min-h-16 content-start gap-1.5 rounded-md border border-dashed p-1.5',
                            drag && 'border-primary/50 bg-primary/5'
                          )}
                          onDragOver={(e) => {
                            if (drag) e.preventDefault();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            dropOn({ row: r, column: c, index: column.elements.length });
                          }}
                        >
                          {column.elements.map((el, i) => {
                            const valid = isValid(el);
                            const active = selected?.kind === 'element' && selected.id === el.id;
                            return (
                              <button
                                key={el.id}
                                type='button'
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.effectAllowed = 'move';
                                  setDrag({ from: { row: r, column: c, index: i } });
                                }}
                                onDragEnd={() => setDrag(null)}
                                onDragOver={(e) => {
                                  if (drag) e.preventDefault();
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  dropOn({ row: r, column: c, index: i });
                                }}
                                onClick={() => setSelected({ kind: 'element', id: el.id })}
                                className={cn(
                                  'bg-background grid cursor-grab gap-0.5 rounded-md border px-2 py-1.5 text-left',
                                  active && 'ring-primary ring-2',
                                  !valid && 'border-destructive'
                                )}
                                title='Click to edit, drag to move'
                              >
                                <span className='flex items-center justify-between gap-2 text-xs font-medium'>
                                  {ELEMENTS[el.type].label}
                                  {!valid && (
                                    <span className='text-destructive text-[10px] font-normal'>
                                      needs fixing
                                    </span>
                                  )}
                                </span>
                                {summary(el) ? (
                                  <span className='text-muted-foreground truncate text-[11px]'>
                                    {summary(el)}
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                          <button
                            type='button'
                            aria-label={`Add an element to row ${r + 1}, column ${c + 1}`}
                            className='text-muted-foreground hover:text-foreground hover:border-primary/60 flex h-7 items-center justify-center gap-1 rounded-md border border-dashed text-xs disabled:cursor-not-allowed disabled:opacity-50'
                            disabled={
                              column.elements.length >= CUSTOM_LIMITS.elementsPerColumn ||
                              elementCount >= CUSTOM_LIMITS.elements
                            }
                            onClick={() => setPickingFor({ row: r, column: c })}
                          >
                            <Icons.add className='size-3.5' aria-hidden='true' />
                            Add
                          </button>
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>

              {/* The inspector: the selected element's or row's own fields. */}
              {element && loc ? (
                <div
                  key={element.id}
                  className='bg-muted/20 grid gap-3 rounded-md border p-3'
                  data-inspector
                >
                  <div className='flex flex-wrap items-center gap-1'>
                    <h4 className='mr-auto text-sm font-medium'>
                      {ELEMENTS[element.type].label}{' '}
                      <span className='text-muted-foreground font-normal'>
                        · row {loc.row + 1}, column {loc.column + 1}
                      </span>
                    </h4>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      aria-label='Move the element up'
                      disabled={loc.index === 0}
                      onClick={() =>
                        setRows(moveElement(rows, loc, { ...loc, index: loc.index - 1 }))
                      }
                    >
                      <Icons.arrowUp className='size-4' aria-hidden='true' />
                    </Button>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      aria-label='Move the element down'
                      disabled={
                        loc.index >= (rows[loc.row]?.columns[loc.column]?.elements.length ?? 1) - 1
                      }
                      onClick={() =>
                        setRows(moveElement(rows, loc, { ...loc, index: loc.index + 1 }))
                      }
                    >
                      <Icons.arrowDown className='size-4' aria-hidden='true' />
                    </Button>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      aria-label='Duplicate the element'
                      onClick={() => {
                        const result = duplicateElement(rows, loc);
                        setRows(result.rows);
                        if (result.id) setSelected({ kind: 'element', id: result.id });
                      }}
                    >
                      <Icons.copy className='size-4' aria-hidden='true' />
                    </Button>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      aria-label='Delete the element'
                      onClick={() => {
                        setRows(removeElement(rows, loc));
                        setSelected(null);
                      }}
                    >
                      <Icons.trash className='size-4' aria-hidden='true' />
                    </Button>
                  </div>
                  <FieldsRenderer
                    form={form}
                    fields={elementFields(element.type)}
                    prefix={`${name}.rows[${loc.row}].columns[${loc.column}].elements[${loc.index}].`}
                  />
                </div>
              ) : rowIndex !== -1 ? (
                <div
                  key={rows[rowIndex]!.id}
                  className='bg-muted/20 grid gap-3 rounded-md border p-3'
                  data-inspector
                >
                  <h4 className='text-sm font-medium'>
                    Row {rowIndex + 1}{' '}
                    <span className='text-muted-foreground font-normal'>
                      · {ROW_LAYOUT_LABELS[rows[rowIndex]!.layout]}
                    </span>
                  </h4>
                  <FieldsRenderer
                    form={form}
                    fields={ROW_FIELDS}
                    prefix={`${name}.rows[${rowIndex}].`}
                  />
                </div>
              ) : rows.length ? (
                <p className='text-muted-foreground text-xs'>
                  Click an element to edit it, or a row’s settings button for its spacing and order.
                  Drag elements to move them between columns.
                </p>
              ) : null}
            </section>
          );
        }}
      />
    </div>
  );
}
