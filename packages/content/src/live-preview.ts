/**
 * Live preview: the admin's builder sends what the editor holds right now to
 * the site's /preview/live frame, which renders it without anything being
 * saved. This module is the contract both apps share: the messages, the
 * document they carry, and the signed session that proves the sender is a
 * signed-in admin (verified on the site before it renders anything).
 *
 * Web Crypto only, so it runs in the browser, Node and edge runtimes alike.
 */

/** `source` on messages from the site frame / from the admin. */
export const PREVIEW_SOURCE = 'ephx-preview';
export const ADMIN_SOURCE = 'ephx-admin';

/** The kinds edited with the section builder, which the live preview renders. */
export const LIVE_PREVIEW_KINDS = [
  'page',
  'service',
  'industry',
  'case_study',
  'section_template'
] as const;
export type LivePreviewKind = (typeof LIVE_PREVIEW_KINDS)[number];

export function isLivePreviewKind(value: unknown): value is LivePreviewKind {
  return typeof value === 'string' && (LIVE_PREVIEW_KINDS as readonly string[]).includes(value);
}

/** A section the editor holds but that does not validate yet: shown as a notice in its place. */
export interface InvalidPreviewSection {
  id: string;
  type: string;
  invalid: true;
  /** The block's name ("Hero"). */
  label: string;
  /** The first thing to fix. */
  message: string;
}

/**
 * What the frame renders. `sections` are stored-shape sections (as save_draft
 * would store them) or InvalidPreviewSection markers; the site validates every
 * section again before rendering it.
 */
export interface LivePreviewDoc {
  /** The page or item title (shown when the first section is not a hero). */
  title: string;
  /** The public path the item will have (listings and the home page use it). */
  path: string;
  sections: unknown[];
  /** Case studies only: the facts ledger under the hero. */
  caseStudy?: { clientName: string | null; facts: unknown };
}

/** admin → frame: render this. `seq` lets the frame report which render it finished. */
export interface RenderMessage {
  source: typeof ADMIN_SOURCE;
  type: 'render';
  seq: number;
  session: string;
  kind: LivePreviewKind;
  doc: LivePreviewDoc;
}

/** frame → admin: a render finished, or failed (`code` says why). */
export interface RenderedMessage {
  source: typeof PREVIEW_SOURCE;
  type: 'rendered';
  seq: number;
  ok: boolean;
  code?: LivePreviewErrorCode;
  error?: string;
}

export type LivePreviewErrorCode = 'expired' | 'denied' | 'invalid' | 'unavailable';

/**
 * frame → admin, besides `ready`, `rendered` and `select`:
 * - `scroll`: where the reader is, as the topmost visible section and how far into it (0–1), so
 *   other devices can show the same place even though their pages are a different height;
 * - `select-section`: a section was picked (pick mode), to open it in the editor.
 */
export interface FrameScrollMessage {
  source: typeof PREVIEW_SOURCE;
  type: 'scroll';
  sectionId: string | null;
  fraction: number;
}
export interface FrameSelectSectionMessage {
  source: typeof PREVIEW_SOURCE;
  type: 'select-section';
  sectionId: string;
}

/** admin → frame, besides `render` and `reveal`: go to this place; turn pick mode on or off. */
export interface ScrollToMessage {
  source: typeof ADMIN_SOURCE;
  type: 'scrollTo';
  sectionId: string | null;
  fraction: number;
}
export interface PickMessage {
  source: typeof ADMIN_SOURCE;
  type: 'pick';
  on: boolean;
}
/** admin → frame: outline this section (the visual editor's selection), or none. */
export interface HighlightMessage {
  source: typeof ADMIN_SOURCE;
  type: 'highlight';
  sectionId: string | null;
}

/** The devices the preview tab can show, at their CSS viewport size (portrait). */
export const PREVIEW_DEVICES = [
  { name: 'phone', label: 'Phone', width: 390, height: 844, rotatable: true },
  { name: 'tablet', label: 'Tablet', width: 820, height: 1180, rotatable: true },
  { name: 'laptop', label: 'Laptop', width: 1280, height: 800, rotatable: false },
  { name: 'desktop', label: 'Desktop', width: 1440, height: 900, rotatable: false }
] as const;
export type PreviewDeviceName = (typeof PREVIEW_DEVICES)[number]['name'];

/**
 * The editor tab and its preview tab talk over a BroadcastChannel (same origin, the admin's), one
 * per item. Nothing secret travels on it: the preview tab mints its own session to render.
 */
export function previewChannelName(kind: LivePreviewKind, key: string): string {
  return `ephx-preview:${kind}:${key}`;
}

/**
 * editor → preview: `doc` (what to render, a moment after every change), `alive` (a heartbeat and
 * the answer to `hello`), `reveal` (show a custom section part), `bye` (the editor closed),
 * `shared` (the draft was saved: its link, or why it could not be).
 * preview → editor: `hello` (send me the document), `select` (open this section, and this part),
 * `share` (save the draft and send its link).
 */
export type PreviewChannelMessage =
  | { from: 'editor'; type: 'doc'; doc: LivePreviewDoc }
  | { from: 'editor'; type: 'alive' }
  | { from: 'editor'; type: 'reveal'; id: string }
  | { from: 'editor'; type: 'bye' }
  | { from: 'editor'; type: 'shared'; url: string | null; error: string | null }
  | { from: 'preview'; type: 'hello' }
  | { from: 'preview'; type: 'share' }
  | { from: 'preview'; type: 'select'; sectionId: string | null; id: string | null };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const nullableString = (v: unknown): v is string | null => v === null || typeof v === 'string';

/** A channel message, checked for shape; anything else is null. */
export function parseChannelMessage(data: unknown): PreviewChannelMessage | null {
  if (!isRecord(data)) return null;
  if (data.from === 'editor') {
    if (data.type === 'alive' || data.type === 'bye') return { from: 'editor', type: data.type };
    if (data.type === 'reveal' && typeof data.id === 'string')
      return { from: 'editor', type: 'reveal', id: data.id };
    if (data.type === 'shared' && nullableString(data.url) && nullableString(data.error))
      return { from: 'editor', type: 'shared', url: data.url, error: data.error };
    if (
      data.type === 'doc' &&
      isRecord(data.doc) &&
      typeof data.doc.title === 'string' &&
      typeof data.doc.path === 'string' &&
      Array.isArray(data.doc.sections)
    )
      return { from: 'editor', type: 'doc', doc: data.doc as unknown as LivePreviewDoc };
    return null;
  }
  if (data.from === 'preview') {
    if (data.type === 'hello' || data.type === 'share') return { from: 'preview', type: data.type };
    if (data.type === 'select' && nullableString(data.sectionId) && nullableString(data.id))
      return { from: 'preview', type: 'select', sectionId: data.sectionId, id: data.id };
  }
  return null;
}

/** How long a session lasts; the admin renews it before then. */
export const LIVE_PREVIEW_TTL_SECONDS = 30 * 60;

/** What a session token asserts. */
export interface PreviewClaims {
  /** The kind and row being edited. */
  kind: LivePreviewKind;
  key: string;
  /** The admin's user id. */
  sub: string;
  /** Expiry, seconds since the epoch. */
  exp: number;
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

async function hmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage]
  );
}

/** Secrets shorter than this are refused: the token is only as strong as the secret. */
export const MIN_SECRET_LENGTH = 32;

/** `<claims>.<signature>`, both base64url; HMAC-SHA256 over the claims part. */
export async function signPreviewSession(secret: string, claims: PreviewClaims): Promise<string> {
  if (secret.length < MIN_SECRET_LENGTH)
    throw new Error(`The live preview secret must be at least ${MIN_SECRET_LENGTH} characters.`);
  const body = toBase64Url(encoder.encode(JSON.stringify(claims)));
  const key = await hmacKey(secret, 'sign');
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)));
  return `${body}.${toBase64Url(signature)}`;
}

export type VerifyResult =
  | { ok: true; claims: PreviewClaims }
  | { ok: false; code: 'expired' | 'denied' };

/**
 * Checks a session token: the signature (constant time, by Web Crypto), the
 * shape of its claims and its expiry. `now` is seconds since the epoch.
 */
export async function verifyPreviewSession(
  secret: string,
  token: unknown,
  now: number = Math.floor(Date.now() / 1000)
): Promise<VerifyResult> {
  if (secret.length < MIN_SECRET_LENGTH || typeof token !== 'string' || token.length > 2048)
    return { ok: false, code: 'denied' };
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return { ok: false, code: 'denied' };
  const signature = fromBase64Url(sig);
  if (!signature) return { ok: false, code: 'denied' };
  const key = await hmacKey(secret, 'verify');
  const valid = await crypto.subtle.verify('HMAC', key, signature, encoder.encode(body));
  if (!valid) return { ok: false, code: 'denied' };
  const decoded = fromBase64Url(body);
  if (!decoded) return { ok: false, code: 'denied' };
  let claims: unknown;
  try {
    claims = JSON.parse(new TextDecoder().decode(decoded));
  } catch {
    return { ok: false, code: 'denied' };
  }
  const c = claims as Partial<PreviewClaims> | null;
  if (
    !c ||
    !isLivePreviewKind(c.kind) ||
    typeof c.key !== 'string' ||
    typeof c.sub !== 'string' ||
    typeof c.exp !== 'number'
  )
    return { ok: false, code: 'denied' };
  if (c.exp <= now) return { ok: false, code: 'expired' };
  return { ok: true, claims: c as PreviewClaims };
}
