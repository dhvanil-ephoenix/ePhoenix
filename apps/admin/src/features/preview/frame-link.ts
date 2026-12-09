import {
  ADMIN_SOURCE,
  PREVIEW_SOURCE,
  type LivePreviewDoc,
  type LivePreviewKind,
  type RenderMessage
} from '@ephoenix/content/live-preview';

export type FrameStatus =
  | { state: 'connecting' }
  | { state: 'updating' }
  | { state: 'ready' }
  | { state: 'error'; message: string };

/** What a frame tells its owner, besides its status. */
export type FrameEvent =
  | { type: 'first-render' }
  | { type: 'select'; sectionId: string | null; id: string }
  | { type: 'select-section'; sectionId: string }
  | { type: 'scroll'; sectionId: string | null; fraction: number };

/** A session token, or why there is none. `force` asks for a fresh one. */
export type TokenSource = (force: boolean) => Promise<string | { error: string }>;

/**
 * One site /preview/live frame, without React or the DOM: what to send it and what its answers
 * mean. Once the frame says it is ready, the latest document is rendered, and again on every new
 * document; only the newest render's answer sets the status (older ones were overtaken); an
 * expired session is renewed and the render retried. The caller checks a message's origin and
 * source window before handing it to `receive`.
 */
export class FrameLink {
  private ready = false;
  private seq = 0;
  private firstRenderPending = false;
  private doc: LivePreviewDoc | null = null;

  constructor(
    private readonly options: {
      kind: LivePreviewKind;
      getToken: TokenSource;
      /** Posts to the frame's window, at the site's origin. */
      post: (message: unknown) => void;
      onStatus: (status: FrameStatus) => void;
      onEvent: (event: FrameEvent) => void;
    }
  ) {}

  /** A new document: render it (once the frame is ready). */
  setDoc(doc: LivePreviewDoc | null): void {
    this.doc = doc;
    void this.render();
  }

  /** Posts a message (a reveal, a scroll, pick mode) when the frame is listening. */
  send(message: unknown): void {
    if (this.ready) this.options.post(message);
  }

  get isReady(): boolean {
    return this.ready;
  }

  async render(force = false): Promise<void> {
    const doc = this.doc;
    if (!this.ready || !doc) return;
    const token = await this.options.getToken(force);
    if (typeof token !== 'string') {
      this.options.onStatus({ state: 'error', message: token.error });
      return;
    }
    this.seq += 1;
    const message: RenderMessage = {
      source: ADMIN_SOURCE,
      type: 'render',
      seq: this.seq,
      session: token,
      kind: this.options.kind,
      doc
    };
    this.options.onStatus({ state: 'updating' });
    this.options.post(message);
  }

  /** A message from the frame (already checked to come from it). */
  receive(raw: unknown): void {
    if (typeof raw !== 'object' || raw === null) return;
    const data = raw as Record<string, unknown>;
    if (data.source !== PREVIEW_SOURCE) return;
    const { onEvent, onStatus } = this.options;
    switch (data.type) {
      case 'ready':
        // A (re)loaded frame: render the document it does not have yet.
        this.ready = true;
        this.firstRenderPending = true;
        void this.render();
        return;
      case 'select':
        if (typeof data.id === 'string')
          onEvent({
            type: 'select',
            sectionId: typeof data.sectionId === 'string' ? data.sectionId : null,
            id: data.id
          });
        return;
      case 'select-section':
        if (typeof data.sectionId === 'string')
          onEvent({ type: 'select-section', sectionId: data.sectionId });
        return;
      case 'scroll':
        if (
          (data.sectionId === null || typeof data.sectionId === 'string') &&
          typeof data.fraction === 'number' &&
          Number.isFinite(data.fraction)
        )
          onEvent({
            type: 'scroll',
            sectionId: data.sectionId,
            fraction: Math.min(Math.max(data.fraction, 0), 1)
          });
        return;
      case 'rendered':
        if (data.seq !== this.seq) return;
        if (data.ok === true) {
          onStatus({ state: 'ready' });
          if (this.firstRenderPending) {
            this.firstRenderPending = false;
            onEvent({ type: 'first-render' });
          }
        } else if (data.code === 'expired') {
          void this.render(true);
        } else {
          onStatus({
            state: 'error',
            message: typeof data.error === 'string' ? data.error : 'The preview failed.'
          });
        }
    }
  }
}
