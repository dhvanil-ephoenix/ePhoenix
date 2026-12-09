'use client';

import type { FieldDef } from '@ephoenix/content/fields';
import { useState, type ReactNode } from 'react';
import { FieldsRenderer } from '@/components/forms/fields-renderer';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isWithin, useIssueContext } from '@/lib/form-issues';

// oxlint-disable-next-line typescript/no-explicit-any -- dynamic, descriptor-driven form
type DynamicForm = any;

/** The top-level fields that belong in a section's Design tab: its Design group, a custom Look. */
const DESIGN_FIELDS = ['design', 'style'];

/** A section's fields for its Content tab (everything but the design). */
export const contentFields = (fields: FieldDef[], custom = false): FieldDef[] =>
  fields.filter((f) => !(f.name === 'design' || (custom && f.name === 'style')));

/**
 * A section's Design tab: a custom section's Look first, then the Design group's options
 * (background, spacing, heading layout, layout, jump-nav label) without the group's own frame.
 */
export function DesignFields({
  form,
  fields,
  prefix,
  custom = false
}: {
  form: DynamicForm;
  fields: FieldDef[];
  /** The section's data path, ending in a dot. */
  prefix: string;
  custom?: boolean;
}) {
  const look = custom ? fields.filter((f) => f.name === 'style') : [];
  const design = fields.find((f) => f.name === 'design');
  return (
    <div className='grid gap-5'>
      {look.length ? <FieldsRenderer form={form} fields={look} prefix={prefix} /> : null}
      {design?.type === 'group' ? (
        <FieldsRenderer form={form} fields={design.fields} prefix={`${prefix}design.`} />
      ) : null}
    </div>
  );
}

/**
 * An open section's two tabs: Content (what it says) and Design (how it looks). With `at` (the
 * section's data path), a tab holding something to fix is marked, and the editor being taken to
 * a problem on the other tab switches to it.
 */
export function SectionTabs({
  content,
  design,
  at
}: {
  content: ReactNode;
  design: ReactNode;
  at?: string;
}) {
  const [tab, setTab] = useState('content');
  const { spots, target } = useIssueContext();
  // A problem being shown on this section: its tab. Adjusted while rendering (state that follows
  // the context), once per request.
  const [seen, setSeen] = useState(0);
  if (at && target && target.nonce !== seen) {
    setSeen(target.nonce);
    if (target.tab && target.tab !== tab && isWithin(target.path, at)) setTab(target.tab);
  }
  const marked = (which: 'content' | 'design') =>
    at ? spots.some((spot) => spot.tab === which && isWithin(spot.path, at)) : false;
  return (
    <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
      <TabsList variant='line'>
        <TabsTrigger value='content'>
          Content
          {marked('content') ? <NeedsFixingDot /> : null}
        </TabsTrigger>
        <TabsTrigger value='design'>
          Design
          {marked('design') ? <NeedsFixingDot /> : null}
        </TabsTrigger>
      </TabsList>
      <TabsContent value='content' className='pt-3'>
        {content}
      </TabsContent>
      <TabsContent value='design' className='pt-3'>
        {design}
      </TabsContent>
    </Tabs>
  );
}

export { DESIGN_FIELDS };

/** A tab's mark for something to fix on it. */
function NeedsFixingDot() {
  return (
    <>
      <span
        aria-hidden='true'
        className='bg-destructive ml-1.5 inline-block size-1.5 rounded-full'
      />
      <span className='sr-only'> (needs fixing)</span>
    </>
  );
}
