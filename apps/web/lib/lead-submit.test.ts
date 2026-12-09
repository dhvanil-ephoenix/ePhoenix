import { describe, expect, it } from 'vitest';
import { ipHash, leadPayload, leadSource, rpcErrorState } from './lead-submit';

const ORIGIN = 'https://www.acme.example';

describe('leadSource', () => {
  it('reads the path and utm parameters from a same-site Referer', () => {
    expect(
      leadSource(
        `${ORIGIN}/contact?utm_source=google&utm_medium=cpc&utm_campaign=q4-launch&x=1`,
        ORIGIN
      )
    ).toEqual({
      sourcePath: '/contact',
      utm: { source: 'google', medium: 'cpc', campaign: 'q4-launch' }
    });
  });

  it('ignores another site, a missing or broken Referer', () => {
    const empty = { sourcePath: null, utm: { source: null, medium: null, campaign: null } };
    expect(leadSource('https://evil.example/contact?utm_source=x', ORIGIN)).toEqual(empty);
    expect(leadSource(null, ORIGIN)).toEqual(empty);
    expect(leadSource('not a url', ORIGIN)).toEqual(empty);
  });

  it('drops invalid utm values and non-page paths', () => {
    const source = leadSource(
      `${ORIGIN}/Contact?utm_source=<script>&utm_medium=${'x'.repeat(200)}`,
      ORIGIN
    );
    expect(source).toEqual({
      sourcePath: null,
      utm: { source: null, medium: null, campaign: null }
    });
  });
});

describe('ipHash', () => {
  const secret = 's'.repeat(40);
  it('hashes the first forwarded hop with the secret', () => {
    const a = ipHash(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }), secret);
    const b = ipHash(new Headers({ 'x-real-ip': '203.0.113.7' }), secret);
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(ipHash(new Headers({ 'x-forwarded-for': '203.0.113.8' }), secret));
    expect(a).not.toBe(ipHash(new Headers({ 'x-forwarded-for': '203.0.113.7' }), 't'.repeat(40)));
  });
});

describe('leadPayload', () => {
  it('has the form fields plus sourcePath and utm', () => {
    const values = {
      fullName: 'Ana',
      email: 'ana@example.com',
      phoneNumber: '',
      companyName: '',
      projectDetails: 'App',
      agreeToMarketing: false
    };
    expect(
      leadPayload(values, {
        sourcePath: '/contact',
        utm: { source: 'x', medium: null, campaign: null }
      })
    ).toEqual({
      ...values,
      sourcePath: '/contact',
      utm: { source: 'x', medium: null, campaign: null }
    });
  });
});

describe('rpcErrorState', () => {
  it('P0429 is the too-many-requests message', () => {
    expect(rpcErrorState({ code: 'P0429', message: 'rate' }, {}, 2)).toMatchObject({
      status: 'error',
      message: expect.stringContaining('Too many requests'),
      attempt: 2
    });
  });

  it('P0422 maps "field: message" pairs to field errors', () => {
    const state = rpcErrorState(
      { code: 'P0422', message: 'email: Email is blocked; projectDetails: Too short' },
      {},
      1
    );
    expect(state.fieldErrors).toEqual({ email: 'Email is blocked', projectDetails: 'Too short' });
    expect(state.message).toBe('Please check the highlighted fields.');
  });

  it('P0422 without a known field shows the message', () => {
    expect(rpcErrorState({ code: 'P0422', message: 'Invalid lead' }, {}, 1)).toMatchObject({
      fieldErrors: {},
      message: 'Invalid lead'
    });
  });

  it('anything else is a generic failure (no database detail leaks)', () => {
    expect(
      rpcErrorState({ code: '42501', message: 'permission denied for table leads' }, {}, 1).message
    ).toBe('Your message could not be sent. Please try again.');
  });
});
