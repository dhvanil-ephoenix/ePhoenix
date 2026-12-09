'use client';

import { Icons } from '@/components/icons';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet
} from '@/components/ui/field';
import {
  CAPABILITIES,
  CAPABILITY_INFO,
  normalizeCapabilities,
  type Capability
} from '../permissions';

/** The permission checkboxes shared by the consent page and the edit dialog. Drafts are always on. */
export function CapabilityCheckboxes({
  id,
  value,
  onChange,
  disabled
}: {
  /** Prefix for the checkbox ids, unique on the page. */
  id: string;
  value: readonly Capability[];
  onChange: (next: Capability[]) => void;
  disabled?: boolean;
}) {
  return (
    <FieldSet>
      <FieldLegend variant='label'>Permissions</FieldLegend>
      <FieldGroup className='gap-3'>
        {CAPABILITIES.map((cap) => {
          const info = CAPABILITY_INFO[cap];
          const checkboxId = `${id}-${cap}`;
          return (
            <Field key={cap} orientation='horizontal'>
              <Checkbox
                id={checkboxId}
                checked={cap === 'draft' || value.includes(cap)}
                disabled={disabled || cap === 'draft'}
                aria-describedby={`${checkboxId}-description`}
                onCheckedChange={(checked) =>
                  onChange(
                    normalizeCapabilities(
                      checked ? [...value, cap] : value.filter((c) => c !== cap)
                    )
                  )
                }
              />
              <FieldContent>
                <FieldLabel htmlFor={checkboxId}>{info.label}</FieldLabel>
                <FieldDescription id={`${checkboxId}-description`}>
                  {info.description}
                  {info.warning && (
                    <span className='text-destructive mt-1 flex items-center gap-1'>
                      <Icons.warning className='size-3.5 shrink-0' aria-hidden='true' />
                      {info.warning}
                    </span>
                  )}
                </FieldDescription>
              </FieldContent>
            </Field>
          );
        })}
      </FieldGroup>
    </FieldSet>
  );
}
