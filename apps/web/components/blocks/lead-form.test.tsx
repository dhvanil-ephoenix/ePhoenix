// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeadFormState } from '@/lib/lead-form';

vi.mock('@/app/actions/lead', () => ({ submitLead: vi.fn<() => Promise<LeadFormState>>() }));
const { LeadForm } = await import('./lead-form');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('LeadForm markup', () => {
  const html = renderToStaticMarkup(<LeadForm submitLabel='Send' successMessage='Thanks' />);

  it('has the live form’s labelled fields', () => {
    for (const name of [
      'fullName',
      'email',
      'phoneNumber',
      'companyName',
      'projectDetails',
      'agreeToMarketing'
    ]) {
      const id = new RegExp(`<(?:input|textarea) id="([^"]+)"[^>]*name="${name}"`).exec(html)?.[1];
      expect(id).toBeTruthy();
      expect(html).toContain(`for="${id}"`);
    }
  });

  it('has a honeypot hidden from people, keyboards and assistive tech', () => {
    expect(html).toMatch(/<div class="[^"]*honeypot[^"]*" aria-hidden="true">/);
    expect(html).toMatch(/name="website"[^>]*tabindex="-1"|tabindex="-1"[^>]*name="website"/i);
  });
});

describe('LeadForm behaviour', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('checks fields before sending and focuses the first invalid one', () => {
    const action = vi.fn<(state: LeadFormState, form: FormData) => Promise<LeadFormState>>();
    act(() => root.render(<LeadForm submitLabel='Send' successMessage='Thanks' action={action} />));
    const form = container.querySelector('form')!;
    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(action).not.toHaveBeenCalled();
    expect(container.querySelector('[name="fullName"]')?.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement?.getAttribute('name')).toBe('fullName');
  });
});
