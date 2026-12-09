'use client';

import { emptyItem, type FieldDef } from '@ephoenix/content/fields';
import { useState, type ReactNode } from 'react';
import { Icons } from '@/components/icons';
import { RichTextEditor } from '@/components/lexical/rich-text-editor';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { RefField } from '@/features/collections/components/ref-field';
import { RefsField } from '@/features/collections/components/refs-field';
import { MediaPickerField } from '@/features/media/components/media-picker-field';
import { isWithin, issuesAt, useIssueContext, useIssueMessages } from '@/lib/form-issues';
import { cn } from '@/lib/utils';

// Field names are only known at runtime (descriptors), so the form's static
// name typing can't apply here; schemaFor() still validates every value.
// oxlint-disable-next-line typescript/no-explicit-any -- dynamic, descriptor-driven form
type DynamicForm = any;

/** Renders field descriptors from @ephoenix/content into `form.AppField`s. */
export function FieldsRenderer({
  form,
  fields,
  prefix = ''
}: {
  form: DynamicForm;
  fields: FieldDef[];
  prefix?: string;
}) {
  return (
    // Two columns when the container (not the window) has room, so the same fields fit both the
    // editor's main column and its narrow side panel.
    <div className='@container'>
      <div className='grid gap-4 @lg:grid-cols-2'>
        {fields.map((f) => (
          <FieldSlot key={f.name} form={form} def={f} name={`${prefix}${f.name}`} />
        ))}
      </div>
    </div>
  );
}

/** Whether a field kind shows its own error (the rest have it shown under them). */
const showsOwnError = (def: FieldDef) =>
  def.type === 'select'
    ? def.display !== 'segmented'
    : !['color', 'media', 'list', 'group'].includes(def.type);

/**
 * One field in its place (`data-field` carries its name, for the editor to find it). Under it,
 * what the editor's failed save found that the field doesn't show itself: a problem at a field
 * kind with no error of its own (an image, a colour, a list's own rule), or one inside a field
 * (a tag, a link in rich text). Lists and groups leave their fields' problems to those fields.
 */
function FieldSlot({ form, def, name }: { form: DynamicForm; def: FieldDef; name: string }) {
  const issues = useIssueContext();
  const { at, inside } = issuesAt(issues, name);
  const container = def.type === 'list' || def.type === 'group';
  const shown = [...(showsOwnError(def) ? [] : at), ...(container ? [] : inside)];
  return (
    <div
      data-field={name}
      data-invalid={at.length + inside.length > 0 || undefined}
      className={cn(!def.half && '@lg:col-span-2')}
    >
      <OneField form={form} def={def} name={name} />
      {shown.length ? (
        <FieldError className='mt-2' errors={shown.map((message) => ({ message }))} />
      ) : null}
    </div>
  );
}

function OneField({ form, def, name }: { form: DynamicForm; def: FieldDef; name: string }) {
  const common = { label: def.label, description: def.description, required: def.required };
  // A ref field's error: its own, or what the editor's failed save listed for it.
  const listed = useIssueMessages(name)[0];

  switch (def.type) {
    case 'text':
    case 'href':
      return (
        <form.AppField
          name={name}
          children={(field: DynamicForm) => (
            <field.TextField
              {...common}
              type={
                def.type === 'text' && def.format === 'email'
                  ? 'email'
                  : def.type === 'text' && def.format === 'phone'
                    ? 'tel'
                    : 'text'
              }
              placeholder={
                def.placeholder ?? (def.type === 'href' ? '/page or https://…' : undefined)
              }
              maxLength={def.type === 'text' ? def.max : undefined}
            />
          )}
        />
      );
    case 'textarea':
      return (
        <form.AppField
          name={name}
          children={(field: DynamicForm) => (
            <field.TextareaField {...common} placeholder={def.placeholder} maxLength={def.max} />
          )}
        />
      );
    case 'number':
      return (
        <form.AppField
          name={name}
          children={(field: DynamicForm) => (
            <field.TextField
              {...common}
              type='number'
              min={def.min}
              max={def.max}
              step={def.integer ? 1 : undefined}
            />
          )}
        />
      );
    case 'select':
      if (def.display === 'segmented') {
        return (
          <form.AppField
            name={name}
            children={(field: DynamicForm) => (
              <field.SegmentedField
                {...common}
                options={def.options}
                clearLabel={def.required ? undefined : (def.emptyLabel ?? 'Default')}
              />
            )}
          />
        );
      }
      return (
        <form.AppField
          name={name}
          children={(field: DynamicForm) => (
            <field.SelectField
              {...common}
              options={def.options}
              clearLabel={def.required ? undefined : (def.emptyLabel ?? 'Default')}
            />
          )}
        />
      );
    case 'toggle':
      return (
        <form.AppField
          name={name}
          children={(field: DynamicForm) => <field.SwitchField {...common} />}
        />
      );
    case 'tags':
      return (
        <form.AppField
          name={name}
          mode='array'
          children={(field: DynamicForm) => (
            <field.TagsField {...common} placeholder={def.placeholder} />
          )}
        />
      );
    case 'color':
      return (
        <form.AppField
          name={name}
          children={(field: DynamicForm) => (
            <field.ColorField label={def.label} description={def.description} />
          )}
        />
      );
    case 'media':
      return (
        <form.Field
          name={name}
          children={(field: DynamicForm) => (
            <MediaPickerField
              {...common}
              accept={def.accept}
              value={field.state.value ?? null}
              onChange={(id: string | null) => field.handleChange(id)}
            />
          )}
        />
      );
    case 'richtext':
      return (
        <form.Field
          name={name}
          children={(field: DynamicForm) => <RichTextField field={field} def={def} />}
        />
      );
    case 'ref':
      return (
        <form.Field
          name={name}
          children={(field: DynamicForm) => (
            <RefField
              {...common}
              collection={def.collection}
              emptyLabel={def.emptyLabel}
              value={field.state.value || null}
              onChange={(id) => field.handleChange(id)}
              error={firstError(field) ?? listed}
            />
          )}
        />
      );
    case 'date':
      return (
        <form.AppField
          name={name}
          children={(field: DynamicForm) => <field.TextField {...common} type='date' />}
        />
      );
    case 'refs':
      return (
        <form.Field
          name={name}
          children={(field: DynamicForm) => (
            <RefsField
              {...common}
              collection={def.collection}
              emptyHint={def.emptyHint}
              maxItems={def.maxItems}
              value={field.state.value ?? []}
              onChange={(ids) => field.handleChange(ids)}
              error={firstError(field) ?? listed}
            />
          )}
        />
      );
    case 'list':
      return <ListField form={form} def={def} name={name} />;
    case 'group':
      return def.nullable ? (
        <NullableGroup form={form} def={def} name={name} />
      ) : (
        <FieldGroup label={def.label} description={def.description}>
          <FieldsRenderer form={form} fields={def.fields} prefix={`${name}.`} />
        </FieldGroup>
      );
  }
}

function firstError(field: DynamicForm): string | undefined {
  const errors: unknown[] = field.state.meta.errors ?? [];
  const first = errors[0] as { message?: string } | string | undefined;
  return typeof first === 'string' ? first : first?.message;
}

function RichTextField({
  field,
  def
}: {
  field: DynamicForm;
  def: Extract<FieldDef, { type: 'richtext' }>;
}) {
  const labelId = `${field.name}-label`;
  const listed = useIssueMessages(field.name)[0];
  const error = firstError(field) ?? listed;
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel id={labelId}>
        {def.label}
        {def.required && ' *'}
      </FieldLabel>
      <RichTextEditor
        value={field.state.value ?? null}
        onChange={(value) => field.handleChange(value)}
        labelledBy={labelId}
        invalid={Boolean(error)}
      />
      {def.description && <FieldDescription>{def.description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}

/** A group stored as null when switched off (e.g. the header's call to action). */
function NullableGroup({
  form,
  def,
  name
}: {
  form: DynamicForm;
  def: Extract<FieldDef, { type: 'group' }>;
  name: string;
}) {
  return (
    <form.Field
      name={name}
      children={(field: DynamicForm) => {
        const on = field.state.value !== null && field.state.value !== undefined;
        const id = `${name}-enabled`;
        return (
          <fieldset className='bg-muted/20 rounded-lg border'>
            <legend className='sr-only'>{def.label}</legend>
            <div className={cn('flex items-center gap-3 px-4 py-2.5', on && 'border-b')}>
              <Switch
                id={id}
                checked={on}
                onCheckedChange={(checked: boolean) =>
                  field.handleChange(checked ? emptyItem(def.fields) : null)
                }
              />
              <label htmlFor={id} className='text-sm font-medium'>
                {def.label}
              </label>
            </div>
            {def.description || on ? (
              <div className='grid gap-4 p-4'>
                {def.description && (
                  <p className='text-muted-foreground text-sm'>{def.description}</p>
                )}
                {on && <FieldsRenderer form={form} fields={def.fields} prefix={`${name}.`} />}
              </div>
            ) : null}
          </fieldset>
        );
      }}
    />
  );
}

/** A titled panel of nested fields (a group). */
function FieldGroup({
  label,
  description,
  children
}: {
  label: ReactNode;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className='bg-muted/20 rounded-lg border'>
      <legend className='sr-only'>{label}</legend>
      <div aria-hidden='true' className='border-b px-4 py-2.5 text-sm font-medium'>
        {label}
      </div>
      <div className='grid gap-4 p-4'>
        {description && <p className='text-muted-foreground text-sm'>{description}</p>}
        {children}
      </div>
    </fieldset>
  );
}

/** The first text in a repeater item, to tell items apart while collapsed. */
function itemSummary(fields: FieldDef[], item: unknown): string | null {
  if (!item || typeof item !== 'object') return null;
  for (const field of fields) {
    if (field.type !== 'text' && field.type !== 'textarea' && field.type !== 'href') continue;
    const value = (item as Record<string, unknown>)[field.name];
    if (typeof value === 'string' && value.trim()) return value.trim().replace(/\s+/g, ' ');
  }
  return null;
}

/**
 * A repeater: each item is a card that folds away, titled by
 * its first text; move, duplicate and remove from its header; "Add" below the last one.
 */
function ListField({
  form,
  def,
  name
}: {
  form: DynamicForm;
  def: Extract<FieldDef, { type: 'list' }>;
  name: string;
}) {
  const itemLabel = def.itemLabel ?? 'Item';
  const noun = itemLabel.toLowerCase();
  // Folded items, by index (kept in step when items move or go).
  const [folded, setFolded] = useState<ReadonlySet<number>>(() => new Set());
  const moveFlag = (from: number, to: number) =>
    setFolded((prev) => {
      const next = new Set<number>();
      for (const i of prev) {
        if (i === from) next.add(to);
        else if (i === to) next.add(from);
        else next.add(i);
      }
      return next;
    });
  const shiftFlags = (at: number, by: 1 | -1) =>
    setFolded((prev) => {
      const next = new Set<number>();
      for (const i of prev) {
        if (by === -1 && i === at) continue;
        next.add(i >= at + (by === 1 ? 0 : 1) ? i + by : i);
      }
      return next;
    });

  // The editor being taken to a problem in a folded item: unfold it. Adjusted while rendering
  // (state that follows the context), once per request.
  const issues = useIssueContext();
  const [seen, setSeen] = useState(0);
  const target = issues.target;
  if (target && target.nonce !== seen) {
    setSeen(target.nonce);
    const at = target.path.startsWith(`${name}[`)
      ? Number.parseInt(target.path.slice(name.length + 1), 10)
      : Number.NaN;
    if (folded.has(at))
      setFolded((prev) => {
        const next = new Set(prev);
        next.delete(at);
        return next;
      });
  }
  const failing = (i: number) => issues.spots.some((spot) => isWithin(spot.path, `${name}[${i}]`));

  return (
    <form.Field
      name={name}
      mode='array'
      children={(field: DynamicForm) => {
        const items: unknown[] = field.state.value ?? [];
        const full = def.maxItems !== undefined && items.length >= def.maxItems;
        return (
          <FieldGroup
            label={
              <>
                {def.label}{' '}
                <span className='text-muted-foreground font-normal'>
                  ({items.length}
                  {def.maxItems !== undefined && ` of ${def.maxItems}`})
                </span>
              </>
            }
            description={def.description}
          >
            {items.length ? (
              <ol className='grid gap-2'>
                {items.map((item, i) => {
                  const open = !folded.has(i);
                  const summary = itemSummary(def.fields, item);
                  const bodyId = `${name}-${i}-body`;
                  const bad = failing(i);
                  return (
                    <li
                      key={i}
                      data-field={`${name}[${i}]`}
                      className={cn('bg-card rounded-md border', bad && 'border-destructive/60')}
                    >
                      <div className='flex items-center gap-1 py-1 pr-1 pl-2'>
                        <button
                          type='button'
                          className='flex min-w-0 flex-1 items-center gap-2 py-1 text-left text-sm'
                          aria-expanded={open}
                          aria-controls={bodyId}
                          onClick={() =>
                            setFolded((prev) => {
                              const next = new Set(prev);
                              if (next.has(i)) next.delete(i);
                              else next.add(i);
                              return next;
                            })
                          }
                        >
                          <Icons.chevronRight
                            aria-hidden='true'
                            className={cn(
                              'text-muted-foreground size-4 shrink-0 transition-transform',
                              open && 'rotate-90'
                            )}
                          />
                          <span className='shrink-0 font-medium'>
                            {itemLabel} {i + 1}
                          </span>
                          {summary ? (
                            <span className='text-muted-foreground truncate'>· {summary}</span>
                          ) : null}
                          {bad ? (
                            <span className='text-destructive ml-auto flex shrink-0 items-center gap-1 text-xs font-medium'>
                              <Icons.alertCircle className='size-3.5' aria-hidden='true' />
                              Needs fixing
                            </span>
                          ) : null}
                        </button>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon-sm'
                          aria-label={`Move ${noun} ${i + 1} up`}
                          disabled={i === 0}
                          onClick={() => {
                            field.moveValue(i, i - 1);
                            moveFlag(i, i - 1);
                          }}
                        >
                          <Icons.arrowUp className='size-4' />
                        </Button>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon-sm'
                          aria-label={`Move ${noun} ${i + 1} down`}
                          disabled={i === items.length - 1}
                          onClick={() => {
                            field.moveValue(i, i + 1);
                            moveFlag(i, i + 1);
                          }}
                        >
                          <Icons.arrowDown className='size-4' />
                        </Button>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon-sm'
                          aria-label={`Duplicate ${noun} ${i + 1}`}
                          disabled={full}
                          onClick={() => {
                            field.insertValue(i + 1, structuredClone(item));
                            shiftFlags(i + 1, 1);
                          }}
                        >
                          <Icons.copy className='size-4' />
                        </Button>
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon-sm'
                          className='hover:text-destructive'
                          aria-label={`Remove ${noun} ${i + 1}`}
                          onClick={() => {
                            field.removeValue(i);
                            shiftFlags(i, -1);
                          }}
                        >
                          <Icons.trash className='size-4' />
                        </Button>
                      </div>
                      {open ? (
                        <div id={bodyId} className='border-t p-3'>
                          <FieldsRenderer
                            form={form}
                            fields={def.fields}
                            prefix={`${name}[${i}].`}
                          />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            ) : null}
            <button
              type='button'
              disabled={full}
              onClick={() => field.pushValue(emptyItem(def.fields))}
              className='text-muted-foreground hover:border-primary/60 hover:text-foreground flex items-center justify-center gap-1.5 rounded-md border border-dashed px-3 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-50'
            >
              <Icons.add className='size-4' aria-hidden='true' />
              {full ? `At most ${def.maxItems}` : `Add ${noun}`}
            </button>
          </FieldGroup>
        );
      }}
    />
  );
}
