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
import { ButtonArrow } from '../halyard/art';

interface LeadFormProps {
  submitLabel: string;
  successMessage: string;
  /** Injected in tests; the server action otherwise. */
  action?: (state: LeadFormState, form: FormData) => Promise<LeadFormState>;
}

type FieldName = keyof LeadFormErrors;

/**
 * The lead form in Halyard's contact section (square fields, the ink pill), with the live form's fields. It posts to a server action
 * through useActionState, so it also works without JavaScript (the page re-renders with the
 * result). With JavaScript the fields are checked first and the first invalid field gets focus.
 * Errors are tied to their field with aria-describedby; a hidden honeypot field catches bots.
 */
export function LeadForm({ submitLabel, successMessage, action = submitLead }: LeadFormProps) {
  const id = useId();
  const [state, formAction, pending] = useActionState(action, initialLeadFormState);
  const [clientErrors, setClientErrors] = useState<LeadFormErrors>({});
  const errors = { ...state.fieldErrors, ...clientErrors };

  if (state.status === 'success') {
    return (
      <output className='contact__form contact__done'>
        <p className='m-text-5'>{successMessage}</p>
      </output>
    );
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    const result = validateLeadForm(new FormData(event.currentTarget));
    if (result.ok) {
      setClientErrors({});
      return;
    }
    event.preventDefault();
    setClientErrors(result.errors);
    const first = Object.keys(result.errors)[0];
    if (first) event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  const value = (name: FieldName) => {
    const current = state.values[name];
    return typeof current === 'string' ? current : undefined;
  };

  const field = (name: FieldName) => ({
    id: `${id}-${name}`,
    name,
    className: 'm-field__control',
    defaultValue: value(name),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${id}-${name}-error` : undefined
  });

  const label = (name: FieldName, text: string) => (
    <label className='m-field__label' htmlFor={`${id}-${name}`}>
      {text}
    </label>
  );

  const error = (name: FieldName) =>
    errors[name] ? (
      <span id={`${id}-${name}-error`} className='m-text-4 hx-field-error'>
        {errors[name]}
      </span>
    ) : null;

  return (
    // key: re-mount after each server response so the echoed values fill the fields again.
    <form
      key={state.attempt}
      className='contact__form'
      action={formAction}
      noValidate
      onSubmit={onSubmit}
    >
      {state.message ? (
        <p className='m-text contact__status' role='alert'>
          {state.message}
        </p>
      ) : null}
      <div className='contact__pair'>
        <div className='m-field'>
          {label('fullName', uiText.form.fullName)}
          <input {...field('fullName')} type='text' autoComplete='name' required maxLength={120} />
          {error('fullName')}
        </div>
        <div className='m-field'>
          {label('email', uiText.form.email)}
          <input {...field('email')} type='email' autoComplete='email' required maxLength={254} />
          {error('email')}
        </div>
      </div>
      <div className='contact__pair'>
        <div className='m-field'>
          {label('phoneNumber', uiText.form.phoneNumber)}
          <input {...field('phoneNumber')} type='tel' autoComplete='tel' maxLength={30} />
          {error('phoneNumber')}
        </div>
        <div className='m-field'>
          {label('companyName', uiText.form.companyName)}
          <input
            {...field('companyName')}
            type='text'
            autoComplete='organization'
            maxLength={160}
          />
          {error('companyName')}
        </div>
      </div>
      <div className='m-field'>
        {label('projectDetails', uiText.form.projectDetails)}
        <textarea {...field('projectDetails')} required maxLength={4000} rows={4} />
        {error('projectDetails')}
      </div>
      <label className='m-text contact__check' htmlFor={`${id}-agreeToMarketing`}>
        <input
          id={`${id}-agreeToMarketing`}
          name='agreeToMarketing'
          type='checkbox'
          defaultChecked={state.values.agreeToMarketing === true}
        />
        <span>{uiText.form.agreeToMarketing}</span>
      </label>
      {/* Honeypot: hidden from people and assistive tech; bots that fill it are ignored. */}
      <div className='hx-honeypot' aria-hidden='true'>
        <label htmlFor={`${id}-website`}>{uiText.leadForm.website}</label>
        <input
          id={`${id}-website`}
          name='website'
          type='text'
          tabIndex={-1}
          autoComplete='off'
          defaultValue=''
        />
      </div>
      <button type='submit' className='m-btn' disabled={pending} aria-busy={pending || undefined}>
        <span className='m-btn__label'>{pending ? uiText.leadForm.sending : submitLabel}</span>
        <ButtonArrow className='m-btn__icon' />
      </button>
    </form>
  );
}
