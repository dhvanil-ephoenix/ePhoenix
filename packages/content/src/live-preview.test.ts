import { describe, expect, it } from 'vitest';
import {
  isLivePreviewKind,
  parseChannelMessage,
  PREVIEW_DEVICES,
  previewChannelName,
  signPreviewSession,
  verifyPreviewSession,
  type PreviewClaims
} from './live-preview';

const SECRET = 'x'.repeat(40);
const NOW = 1_800_000_000;
const claims: PreviewClaims = {
  kind: 'page',
  key: '6f1c8a52-1111-4222-8333-944455556666',
  sub: 'user-1',
  exp: NOW + 60
};

describe('live preview session', () => {
  it('verifies a token it signed', async () => {
    const token = await signPreviewSession(SECRET, claims);
    expect(await verifyPreviewSession(SECRET, token, NOW)).toEqual({ ok: true, claims });
  });

  it('reports an expired token as expired, not denied', async () => {
    const token = await signPreviewSession(SECRET, claims);
    expect(await verifyPreviewSession(SECRET, token, claims.exp)).toEqual({
      ok: false,
      code: 'expired'
    });
  });

  it('denies another secret, a changed body and a changed signature', async () => {
    const token = await signPreviewSession(SECRET, claims);
    expect((await verifyPreviewSession('y'.repeat(40), token, NOW)).ok).toBe(false);
    const [body, sig] = token.split('.');
    const forged = btoa(JSON.stringify({ ...claims, kind: 'service' }))
      .replaceAll('=', '')
      .replaceAll('+', '-')
      .replaceAll('/', '_');
    expect((await verifyPreviewSession(SECRET, `${forged}.${sig}`, NOW)).ok).toBe(false);
    const flipped = `${body}.${sig!.slice(0, -2)}${sig!.endsWith('AA') ? 'BB' : 'AA'}`;
    expect((await verifyPreviewSession(SECRET, flipped, NOW)).ok).toBe(false);
  });

  it('denies malformed tokens without throwing', async () => {
    for (const token of [undefined, 42, '', 'a', 'a.b.c', '***.***', 'x'.repeat(3000)])
      expect(await verifyPreviewSession(SECRET, token, NOW)).toEqual({ ok: false, code: 'denied' });
  });

  it('refuses a short secret on both sides', async () => {
    await expect(signPreviewSession('short', claims)).rejects.toThrow(/at least 32/);
    const token = await signPreviewSession(SECRET, claims);
    expect((await verifyPreviewSession('short', token, NOW)).ok).toBe(false);
  });

  it('knows the sectioned kinds', () => {
    expect(isLivePreviewKind('case_study')).toBe(true);
    expect(isLivePreviewKind('post')).toBe(false);
    expect(isLivePreviewKind(undefined)).toBe(false);
  });
});

describe('preview tab channel', () => {
  const doc = { title: 'Home', path: '/', sections: [] };

  it('names one channel per item', () => {
    expect(previewChannelName('page', claims.key)).toBe(`ephx-preview:page:${claims.key}`);
    expect(previewChannelName('service', claims.key)).not.toBe(
      previewChannelName('page', claims.key)
    );
  });

  it('accepts the messages of each side', () => {
    expect(parseChannelMessage({ from: 'editor', type: 'doc', doc })).toEqual({
      from: 'editor',
      type: 'doc',
      doc
    });
    expect(parseChannelMessage({ from: 'editor', type: 'alive' })).toEqual({
      from: 'editor',
      type: 'alive'
    });
    expect(parseChannelMessage({ from: 'editor', type: 'reveal', id: 'p1' })).toMatchObject({
      id: 'p1'
    });
    expect(parseChannelMessage({ from: 'preview', type: 'share' })).toEqual({
      from: 'preview',
      type: 'share'
    });
    expect(
      parseChannelMessage({ from: 'editor', type: 'shared', url: 'https://x.test/a', error: null })
    ).toEqual({ from: 'editor', type: 'shared', url: 'https://x.test/a', error: null });
    expect(parseChannelMessage({ from: 'preview', type: 'hello' })).toEqual({
      from: 'preview',
      type: 'hello'
    });
    expect(
      parseChannelMessage({ from: 'preview', type: 'select', sectionId: 's1', id: null })
    ).toEqual({ from: 'preview', type: 'select', sectionId: 's1', id: null });
  });

  it('drops anything malformed', () => {
    for (const bad of [
      null,
      'doc',
      [],
      { from: 'site', type: 'doc', doc },
      { from: 'editor', type: 'doc', doc: { title: 'x', path: '/' } },
      { from: 'editor', type: 'reveal', id: 3 },
      { from: 'preview', type: 'select', sectionId: 1, id: null },
      { from: 'preview', type: 'render' },
      { from: 'editor', type: 'shared', url: 3, error: null }
    ])
      expect(parseChannelMessage(bad)).toBeNull();
  });

  it('offers phone to desktop, narrowest first', () => {
    const widths = PREVIEW_DEVICES.map((d) => d.width);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(PREVIEW_DEVICES.map((d) => d.name)).toEqual(['phone', 'tablet', 'laptop', 'desktop']);
  });
});
