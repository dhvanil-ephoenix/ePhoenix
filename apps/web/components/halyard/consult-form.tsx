'use client';

import { useActionState, useId, useState, type FormEvent } from 'react';
import { submitLead } from '@/app/actions/lead';
import {
  initialLeadFormState,
  validateLeadForm,
  type LeadFormErrors,
  type LeadFormState
} from '@/lib/lead-form';
import { uiText } from '@/lib/ui-text';
import { ButtonArrow } from './art';

interface ConsultFormProps {
  /** The services to choose from (the service category names). */
  services: readonly string[];
  submitLabel: string;
  /** Injected in tests; the server action otherwise. */
  action?: (state: LeadFormState, form: FormData) => Promise<LeadFormState>;
}

type FieldName = 'fullName' | 'email' | 'projectDetails';

/**
 * The short free-consultation form in Halyard's report (name, work email, service). It is a lead
 * like the contact form: the same server action, fill-time token and honeypot. The service choice
 * posts as the lead's project details ("Free consultation: <service>"), so it needs no new field
 * and works without JavaScript.
 */
export function ConsultForm({ services, submitLabel, action = submitLead }: ConsultFormProps) {
  const id = useId();
  const [state, formAction, pending] = useActionState(action, initialLeadFormState);
  const [clientErrors, setClientErrors] = useState<LeadFormErrors>({});
  const errors: LeadFormErrors = { ...state.fieldErrors, ...clientErrors };

  if (state.status === 'success') {
    return <output className='m-text report__status'>{uiText.halyard.consultSent}</output>;
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    const result = validateLeadForm(new FormData(event.currentTarget));
    if (result.ok) {
      setClientErrors({});
      return;
    }
    event.preventDefault();
    setClientErrors(result.errors);
    const first = (['fullName', 'email', 'projectDetails'] as const).find(
      (name) => result.errors[name]
    );
    if (first) event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  const value = (name: FieldName) => {
    const current = state.values[name];
    return typeof current === 'string' ? current : undefined;
  };
  const described = (name: FieldName) => (errors[name] ? `${id}-${name}-error` : undefined);
  const error = (name: FieldName) =>
    errors[name] ? (
      <span id={`${id}-${name}-error`} className='m-text-4 hx-field-error'>
        {errors[name]}
      </span>
    ) : null;

  return (
    <form
      key={state.attempt}
      className='report__form'
      action={formAction}
      noValidate
      onSubmit={onSubmit}
    >
      <label className='m-field'>
        <span className='m-field__label'>{uiText.halyard.name}</span>
        <input
          className='m-field__control'
          name='fullName'
          type='text'
          autoComplete='name'
          required
          maxLength={120}
          defaultValue={value('fullName')}
          aria-invalid={errors.fullName ? true : undefined}
          aria-describedby={described('fullName')}
        />
        {error('fullName')}
      </label>
      <label className='m-field'>
        <span className='m-field__label'>{uiText.halyard.workEmail}</span>
        <input
          className='m-field__control'
          name='email'
          type='email'
          autoComplete='email'
          required
          maxLength={254}
          defaultValue={value('email')}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={described('email')}
        />
        {error('email')}
      </label>
      <label className='m-field report__service'>
        <span className='m-field__label'>{uiText.halyard.consultService}</span>
        <select
          className='m-field__control'
          name='projectDetails'
          defaultValue={value('projectDetails')}
          aria-invalid={errors.projectDetails ? true : undefined}
          aria-describedby={described('projectDetails')}
        >
          {services.map((service) => (
            <option key={service} value={uiText.halyard.consultDetails(service)}>
              {service}
            </option>
          ))}
        </select>
        {error('projectDetails')}
      </label>
      {/* Honeypot: hidden from people and assistive tech; bots that fill it are ignored. */}
      <div className='hx-honeypot' aria-hidden='true'>
        <label htmlFor={`${id}-website`}>{uiText.leadForm.website}</label>
        <input id={`${id}-website`} name='website' type='text' tabIndex={-1} autoComplete='off' />
      </div>
      <button className='m-btn' type='submit' disabled={pending} aria-busy={pending || undefined}>
        <span className='m-btn__label'>{pending ? uiText.leadForm.sending : submitLabel}</span>
        <ButtonArrow className='m-btn__icon' />
      </button>
      <output className='m-text report__status'>{state.message ?? ''}</output>
    </form>
  );
}
