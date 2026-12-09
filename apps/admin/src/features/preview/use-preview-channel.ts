'use client';

import {
  previewChannelName,
  type LivePreviewDoc,
  type LivePreviewKind
} from '@ephoenix/content/live-preview';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EditorEnd, HEARTBEAT_MS, PreviewEnd, type EditorState } from './channel';

/** How long a new preview tab waits for an editor before showing the saved version. */
const ABSENT_AFTER_MS = 1500;

const openChannel = (kind: LivePreviewKind, key: string) =>
  typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel(previewChannelName(kind, key));

/**
 * The editor's side: `doc` goes to any preview tab of this item (the caller debounces it), with a
 * heartbeat and a goodbye when the tab closes. Picks and share requests from a preview come back
 * through the handlers.
 */
export function useEditorChannel({
  kind,
  itemKey,
  doc,
  onSelect,
  onShare
}: {
  kind: LivePreviewKind;
  itemKey: string;
  doc: LivePreviewDoc;
  onSelect: (sectionId: string | null, id: string | null) => void;
  onShare: () => void;
}) {
  const handlers = useRef({ onSelect, onShare });
  useLayoutEffect(() => {
    handlers.current = { onSelect, onShare };
  });
  const end = useRef<EditorEnd | null>(null);

  useEffect(() => {
    const channel = openChannel(kind, itemKey);
    if (!channel) return;
    const editor = new EditorEnd(channel, {
      onSelect: (sectionId, id) => handlers.current.onSelect(sectionId, id),
      onShare: () => handlers.current.onShare()
    });
    end.current = editor;
    const beat = window.setInterval(() => editor.alive(), HEARTBEAT_MS);
    const bye = () => editor.close();
    window.addEventListener('pagehide', bye);
    return () => {
      window.clearInterval(beat);
      window.removeEventListener('pagehide', bye);
      end.current = null;
      editor.close();
    };
  }, [kind, itemKey]);

  useEffect(() => {
    end.current?.setDoc(doc);
  }, [doc]);

  const reveal = useCallback((id: string) => end.current?.reveal(id), []);
  const shared = useCallback(
    (result: { url: string } | { error: string }) => end.current?.shared(result),
    []
  );
  return { reveal, shared };
}

export type PreviewEditorState = EditorState | 'absent';

/**
 * The preview tab's side: the editor's latest document and whether the editor is there
 * ('waiting' at first, 'absent' if no editor answers, 'connected', or 'closed' once it has gone).
 */
export function usePreviewTabChannel(kind: LivePreviewKind, itemKey: string) {
  const [doc, setDoc] = useState<LivePreviewDoc | null>(null);
  const [state, setState] = useState<PreviewEditorState>('waiting');
  const [reveal, setReveal] = useState<{ id: string; nonce: number } | null>(null);
  const [shared, setShared] = useState<{ url: string | null; error: string | null } | null>(null);
  const end = useRef<PreviewEnd | null>(null);

  useEffect(() => {
    const channel = openChannel(kind, itemKey);
    if (!channel) return;
    const preview = new PreviewEnd(channel, {
      onDoc: setDoc,
      onState: setState,
      onReveal: (id) => setReveal({ id, nonce: Date.now() }),
      onShared: setShared
    });
    end.current = preview;
    preview.hello();
    const absent = window.setTimeout(
      () => setState((now) => (now === 'waiting' ? 'absent' : now)),
      ABSENT_AFTER_MS
    );
    const check = window.setInterval(() => preview.check(), HEARTBEAT_MS / 2);
    // Back to a hidden tab: ask again (the editor may have reloaded meanwhile).
    const onVisible = () => {
      if (document.visibilityState === 'visible') preview.hello();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(absent);
      window.clearInterval(check);
      document.removeEventListener('visibilitychange', onVisible);
      end.current = null;
      preview.close();
    };
  }, [kind, itemKey]);

  const select = useCallback(
    (sectionId: string | null, id: string | null) => end.current?.select(sectionId, id),
    []
  );
  const share = useCallback(() => {
    setShared(null);
    end.current?.share();
  }, []);
  return { doc, state, reveal, shared, select, share };
}
