import {
  parseChannelMessage,
  type LivePreviewDoc,
  type PreviewChannelMessage
} from '@ephoenix/content/live-preview';

/** What a BroadcastChannel offers that the ends use (a fake in tests). */
export interface ChannelLike {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  close(): void;
}

/** How often the editor says it is still there, and how long the preview waits before doubting. */
export const HEARTBEAT_MS = 4000;
export const EDITOR_GONE_MS = 3 * HEARTBEAT_MS;

type EditorMessage = Extract<PreviewChannelMessage, { from: 'editor' }>;
type PreviewMessage = Extract<PreviewChannelMessage, { from: 'preview' }>;
// Distributive, so each message keeps its own fields.
type Body<M> = M extends unknown ? Omit<M, 'from'> : never;

/**
 * The editor tab's end: it sends the document a moment after every change (the caller debounces),
 * answers a preview tab's `hello` with the document, says it is alive, and passes a preview's
 * picks and share requests on.
 */
export class EditorEnd {
  private doc: LivePreviewDoc | null = null;
  private closed = false;

  constructor(
    private readonly channel: ChannelLike,
    private readonly handlers: {
      onSelect: (sectionId: string | null, id: string | null) => void;
      onShare: () => void;
    }
  ) {
    channel.addEventListener('message', (event) => {
      const message = parseChannelMessage(event.data);
      if (message?.from !== 'preview') return;
      if (message.type === 'hello') {
        this.post({ type: 'alive' });
        if (this.doc) this.post({ type: 'doc', doc: this.doc });
      } else if (message.type === 'select') this.handlers.onSelect(message.sectionId, message.id);
      else if (message.type === 'share') this.handlers.onShare();
    });
  }

  private post(message: Body<EditorMessage>) {
    // A closed BroadcastChannel throws on postMessage. (A channel has no target origin: it only
    // reaches this origin's own tabs.)
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    if (!this.closed) this.channel.postMessage({ from: 'editor', ...message });
  }

  setDoc(doc: LivePreviewDoc): void {
    this.doc = doc;
    this.post({ type: 'doc', doc });
  }

  alive(): void {
    this.post({ type: 'alive' });
  }

  reveal(id: string): void {
    this.post({ type: 'reveal', id });
  }

  shared(result: { url: string } | { error: string }): void {
    this.post(
      'url' in result
        ? { type: 'shared', url: result.url, error: null }
        : { type: 'shared', url: null, error: result.error }
    );
  }

  close(): void {
    this.post({ type: 'bye' });
    this.closed = true;
    this.channel.close();
  }
}

export type EditorState = 'waiting' | 'connected' | 'closed';

/**
 * The preview tab's end: it asks for the document, takes each new one, and tracks whether the
 * editor is still there (`bye`, or no heartbeat for a while, means closed; any message means it
 * is back).
 */
export class PreviewEnd {
  private state: EditorState = 'waiting';
  private lastHeard = 0;
  private closed = false;

  constructor(
    private readonly channel: ChannelLike,
    private readonly handlers: {
      onDoc: (doc: LivePreviewDoc) => void;
      onState: (state: EditorState) => void;
      onReveal: (id: string) => void;
      onShared: (result: { url: string | null; error: string | null }) => void;
    },
    private readonly now: () => number = () => Date.now()
  ) {
    channel.addEventListener('message', (event) => {
      const message = parseChannelMessage(event.data);
      if (message?.from !== 'editor') return;
      if (message.type === 'bye') return this.setState('closed');
      this.lastHeard = this.now();
      this.setState('connected');
      if (message.type === 'doc') this.handlers.onDoc(message.doc);
      else if (message.type === 'reveal') this.handlers.onReveal(message.id);
      else if (message.type === 'shared')
        this.handlers.onShared({ url: message.url, error: message.error });
    });
  }

  private post(message: Body<PreviewMessage>) {
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    if (!this.closed) this.channel.postMessage({ from: 'preview', ...message });
  }

  private setState(state: EditorState) {
    if (state === this.state) return;
    this.state = state;
    this.handlers.onState(state);
  }

  hello(): void {
    this.post({ type: 'hello' });
  }

  select(sectionId: string | null, id: string | null): void {
    this.post({ type: 'select', sectionId, id });
  }

  share(): void {
    this.post({ type: 'share' });
  }

  /** Called now and then: a connected editor that has gone quiet is taken as closed. */
  check(): void {
    if (this.state === 'connected' && this.now() - this.lastHeard > EDITOR_GONE_MS)
      this.setState('closed');
  }

  close(): void {
    this.closed = true;
    this.channel.close();
  }
}
