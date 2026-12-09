import { beforeEach, describe, expect, it, vi } from 'vitest';
import { issueToken } from '@/lib/lead-token';
import { initialLeadFormState } from '@/lib/lead-form';

const SECRET = 'f'.repeat(40);
const SUBMIT = 'g'.repeat(40);

const jar = new Map<string, string>();
const setCookie = vi.fn<(name: string, value: string, options: object) => void>((name, value) => {
  jar.set(name, value);
});
const requestHeaders = new Headers();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: setCookie
  }),
  headers: async () => requestHeaders
}));
const rpc =
  vi.fn<
    (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ error: { code: string; message: string } | null }>
  >();
vi.mock('@ephoenix/db/public', () => ({ createPublicClient: () => ({ rpc }) }));

const { submitLead } = await import('./lead');

const form = (fields: Record<string, string> = {}) => {
  const data = new FormData();
  const all = {
    fullName: 'Ana',
    email: 'ana@example.com',
    phoneNumber: '',
    companyName: 'Acme',
    projectDetails: 'An app',
    ...fields
  };
  for (const [key, value] of Object.entries(all)) data.set(key, value);
  return data;
};

beforeEach(() => {
  vi.stubEnv('LEAD_FORM_SECRET', SECRET);
  vi.stubEnv('LEAD_SUBMIT_SECRET', SUBMIT);
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.acme.example');
  jar.clear();
  jar.set('site_lf', issueToken(SECRET, Date.now() - 10_000));
  setCookie.mockClear();
  rpc.mockReset();
  rpc.mockResolvedValue({ error: null });
  for (const key of [...requestHeaders.keys()]) requestHeaders.delete(key);
  requestHeaders.set('referer', 'https://www.acme.example/contact?utm_source=newsletter');
  requestHeaders.set('x-forwarded-for', '203.0.113.7');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('submitLead', () => {
  it('sends a valid form to submit_lead with the source, utm and an IP hash', async () => {
    const state = await submitLead(initialLeadFormState, form({ agreeToMarketing: 'on' }));
    expect(state).toMatchObject({ status: 'success', attempt: 1 });
    expect(rpc).toHaveBeenCalledWith('submit_lead', {
      p_payload: {
        fullName: 'Ana',
        email: 'ana@example.com',
        phoneNumber: '',
        companyName: 'Acme',
        projectDetails: 'An app',
        agreeToMarketing: true,
        sourcePath: '/contact',
        utm: { source: 'newsletter', medium: null, campaign: null }
      },
      p_ip_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
      p_secret: SUBMIT
    });
  });

  it('pretends success for a filled honeypot and stores nothing', async () => {
    const state = await submitLead(initialLeadFormState, form({ website: 'https://spam.example' }));
    expect(state.status).toBe('success');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects a form sent within 3 s of the first page view, without resetting the clock', async () => {
    jar.set('site_lf', issueToken(SECRET, Date.now() - 500));
    const state = await submitLead(initialLeadFormState, form());
    expect(state).toMatchObject({
      status: 'error',
      message: expect.stringContaining('wait a moment')
    });
    expect(state.values.fullName).toBe('Ana');
    expect(rpc).not.toHaveBeenCalled();
    expect(setCookie).not.toHaveBeenCalled();
  });

  it('issues a fresh token when the cookie is missing or forged', async () => {
    jar.delete('site_lf');
    expect((await submitLead(initialLeadFormState, form())).status).toBe('error');
    expect(setCookie).toHaveBeenCalledWith(
      'site_lf',
      expect.stringMatching(/^\d{13}\./),
      expect.objectContaining({ httpOnly: true })
    );
    jar.set('site_lf', `${Date.now() - 10_000}.${'0'.repeat(64)}`);
    expect((await submitLead(initialLeadFormState, form())).status).toBe('error');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns field errors from the shared schema', async () => {
    const state = await submitLead(
      initialLeadFormState,
      form({ email: 'nope', projectDetails: '' })
    );
    expect(state.fieldErrors).toEqual({
      email: 'Enter a valid email address',
      projectDetails: 'Required'
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('maps P0429 and P0422 from the database', async () => {
    rpc.mockResolvedValue({ error: { code: 'P0429', message: 'slow down' } });
    expect((await submitLead(initialLeadFormState, form())).message).toContain('Too many requests');
    rpc.mockResolvedValue({ error: { code: 'P0422', message: 'email: Not accepted' } });
    expect((await submitLead(initialLeadFormState, form())).fieldErrors).toEqual({
      email: 'Not accepted'
    });
  });

  it('refuses to run without its secrets', async () => {
    vi.stubEnv('LEAD_SUBMIT_SECRET', 'short');
    const state = await submitLead(initialLeadFormState, form());
    expect(state.message).toContain('unavailable');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('counts attempts so the form re-mounts with the echoed values', async () => {
    const first = await submitLead(initialLeadFormState, form({ email: 'bad' }));
    const second = await submitLead(first, form({ email: 'bad' }));
    expect(second.attempt).toBe(2);
    expect(second.values.email).toBe('bad');
  });
});
