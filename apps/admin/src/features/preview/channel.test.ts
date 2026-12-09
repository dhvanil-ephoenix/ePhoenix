import { describe, expect, it, vi } from 'vitest';
import { EDITOR_GONE_MS, EditorEnd, PreviewEnd, type ChannelLike } from './channel';

/** Two ends of one channel, delivering at once (a BroadcastChannel never echoes to its sender). */
type FakeChannel = ChannelLike & { peer?: FakeChannel; listeners: ((e: MessageEvent) => void)[] };

const makeChannel = (): FakeChannel => ({
  listeners: [],
  addEventListener(_type, listener) {
    this.listeners.push(listener);
  },
  postMessage(message) {
    // A structured clone, as a real channel makes.
    for (const listener of this.peer?.listeners ?? [])
      listener({ data: structuredClone(message) } as MessageEvent);
  },
  close: vi.fn<() => void>()
});

function pair(): [ChannelLike, ChannelLike] {
  const make = makeChannel;
  const a = make();
  const b = make();
  a.peer = b;
  b.peer = a;
  return [a, b];
}

const doc = (title: string) => ({ title, path: '/a', sections: [] });

function setup() {
  const [editorSide, previewSide] = pair();
  let time = 1000;
  const editorCalls = {
    select: vi.fn<(sectionId: string | null, id: string | null) => void>(),
    share: vi.fn<() => void>()
  };
  const editor = new EditorEnd(editorSide, {
    onSelect: editorCalls.select,
    onShare: editorCalls.share
  });
  const seen = {
    docs: [] as unknown[],
    states: [] as string[],
    reveals: [] as string[],
    shared: [] as unknown[]
  };
  const preview = new PreviewEnd(
    previewSide,
    {
      onDoc: (d) => seen.docs.push(d),
      onState: (s) => seen.states.push(s),
      onReveal: (id) => seen.reveals.push(id),
      onShared: (r) => seen.shared.push(r)
    },
    () => time
  );
  return { editor, preview, editorCalls, seen, tick: (ms: number) => (time += ms) };
}

describe('editor ↔ preview tab channel', () => {
  it('a preview that says hello gets the latest document, and every change after', () => {
    const t = setup();
    t.preview.hello();
    expect(t.seen.docs).toEqual([]);
    expect(t.seen.states).toEqual(['connected']);
    t.editor.setDoc(doc('One'));
    t.editor.setDoc(doc('Two'));
    t.preview.hello();
    expect(t.seen.docs).toEqual([doc('One'), doc('Two'), doc('Two')]);
  });

  it('passes picks and share requests to the editor, and the link back', () => {
    const t = setup();
    t.preview.select('s1', null);
    t.preview.share();
    expect(t.editorCalls.select).toHaveBeenCalledWith('s1', null);
    expect(t.editorCalls.share).toHaveBeenCalledOnce();
    t.editor.shared({ url: 'https://site.test/api/preview?token=x' });
    t.editor.shared({ error: 'Some fields need fixing.' });
    t.editor.reveal('part-1');
    expect(t.seen.shared).toEqual([
      { url: 'https://site.test/api/preview?token=x', error: null },
      { url: null, error: 'Some fields need fixing.' }
    ]);
    expect(t.seen.reveals).toEqual(['part-1']);
  });

  it('knows when the editor has gone, and when it is back', () => {
    const t = setup();
    t.editor.alive();
    t.tick(EDITOR_GONE_MS - 1);
    t.preview.check();
    expect(t.seen.states).toEqual(['connected']);
    t.tick(2);
    t.preview.check();
    expect(t.seen.states).toEqual(['connected', 'closed']);
    t.editor.alive();
    expect(t.seen.states.at(-1)).toBe('connected');
    t.editor.close();
    expect(t.seen.states.at(-1)).toBe('closed');
    // Closing twice (pagehide, then unmount) never posts on the closed channel.
    expect(() => t.editor.close()).not.toThrow();
    t.editor.setDoc(doc('After'));
    expect(t.seen.docs).toEqual([]);
  });
});
