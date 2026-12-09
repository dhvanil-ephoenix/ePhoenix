import { describe, expect, it, vi } from 'vitest';
import { FrameLink, type FrameEvent, type FrameStatus } from './frame-link';

const doc = (title: string) => ({ title, path: '/x', sections: [] });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(token: string | { error: string } = 'tok') {
  const posted: Record<string, unknown>[] = [];
  const statuses: FrameStatus[] = [];
  const events: FrameEvent[] = [];
  const getToken = vi.fn<(force: boolean) => Promise<string | { error: string }>>(
    async () => token
  );
  const link = new FrameLink({
    kind: 'page',
    getToken,
    post: (m) => posted.push(m as Record<string, unknown>),
    onStatus: (s) => statuses.push(s),
    onEvent: (e) => events.push(e)
  });
  const ready = () => link.receive({ source: 'ephx-preview', type: 'ready' });
  const rendered = (seq: number, extra: Record<string, unknown> = { ok: true }) =>
    link.receive({ source: 'ephx-preview', type: 'rendered', seq, ...extra });
  return { link, posted, statuses, events, getToken, ready, rendered };
}

describe('FrameLink', () => {
  it('waits for the frame, then renders the latest document', async () => {
    const t = setup();
    t.link.setDoc(doc('One'));
    t.link.setDoc(doc('Two'));
    await flush();
    expect(t.posted).toEqual([]);
    t.ready();
    await flush();
    expect(t.posted).toEqual([
      {
        source: 'ephx-admin',
        type: 'render',
        seq: 1,
        session: 'tok',
        kind: 'page',
        doc: doc('Two')
      }
    ]);
    expect(t.statuses.at(-1)).toEqual({ state: 'updating' });
  });

  it('lets only the newest render set the status, and reports the first render once', async () => {
    const t = setup();
    t.ready();
    t.link.setDoc(doc('A'));
    await flush();
    t.link.setDoc(doc('B'));
    await flush();
    t.rendered(1);
    expect(t.statuses.at(-1)).toEqual({ state: 'updating' });
    t.rendered(2);
    expect(t.statuses.at(-1)).toEqual({ state: 'ready' });
    t.link.setDoc(doc('C'));
    await flush();
    t.rendered(3);
    expect(t.events.filter((e) => e.type === 'first-render')).toHaveLength(1);
  });

  it('renews an expired session and tries again', async () => {
    const t = setup();
    t.link.setDoc(doc('A'));
    t.ready();
    await flush();
    t.rendered(1, { ok: false, code: 'expired' });
    await flush();
    expect(t.getToken).toHaveBeenLastCalledWith(true);
    expect(t.posted.at(-1)).toMatchObject({ seq: 2 });
  });

  it('shows why a render or the session failed', async () => {
    const t = setup();
    t.link.setDoc(doc('A'));
    t.ready();
    await flush();
    t.rendered(1, { ok: false, code: 'invalid', error: 'Bad section' });
    expect(t.statuses.at(-1)).toEqual({ state: 'error', message: 'Bad section' });

    const s = setup({ error: 'No secret' });
    s.link.setDoc(doc('A'));
    s.ready();
    await flush();
    expect(s.posted).toEqual([]);
    expect(s.statuses.at(-1)).toEqual({ state: 'error', message: 'No secret' });
  });

  it('passes on picks and scrolls, and ignores anything else', () => {
    const t = setup();
    const from = (m: Record<string, unknown>) => t.link.receive({ source: 'ephx-preview', ...m });
    from({ type: 'select', sectionId: 's1', id: 'p1' });
    from({ type: 'select-section', sectionId: 's2' });
    from({ type: 'scroll', sectionId: 's3', fraction: 1.4 });
    from({ type: 'scroll', sectionId: 's3', fraction: Number.NaN });
    from({ type: 'select', id: 4 });
    t.link.receive({ source: 'ephx-admin', type: 'select', id: 'x' });
    t.link.receive(null);
    expect(t.events).toEqual([
      { type: 'select', sectionId: 's1', id: 'p1' },
      { type: 'select-section', sectionId: 's2' },
      { type: 'scroll', sectionId: 's3', fraction: 1 }
    ]);
  });

  it('sends other messages only once the frame listens', () => {
    const t = setup();
    t.link.send({ type: 'reveal' });
    expect(t.posted).toEqual([]);
    t.ready();
    t.link.send({ type: 'reveal' });
    expect(t.posted).toEqual([{ type: 'reveal' }]);
  });
});
