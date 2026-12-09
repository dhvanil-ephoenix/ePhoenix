import 'server-only';
import { lookup as lookupCallback, type LookupAddress, type LookupOptions } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { imageSize } from 'image-size';
import { Agent, fetch as pinnedFetch } from 'undici';
import { MAX_IMAGE_BYTES as IMAGE_LIMIT, type ImageMime } from '@/features/media/schema';
import { ToolError } from './tool';

/*
 * Downloads an image from a URL an AI agent gave, without letting that URL reach anything
 * private (server-side request forgery):
 *   - https only, port 443, no credentials in the URL;
 *   - the host is resolved first and every address it resolves to must be public (no private,
 *     loopback, link-local, carrier-grade NAT, multicast, reserved or cloud-metadata ranges, in
 *     IPv4 or IPv6, including IPv4 addresses embedded in IPv6);
 *   - every connection resolves the host again through safeLookup and refuses a non-public
 *     answer, so the address checked is the address connected to (no DNS rebinding);
 *   - redirects are followed by hand, at most MAX_REDIRECTS, each hop checked the same way;
 *   - one timeout for the whole download, and the body is streamed and cut off past the limit;
 *   - the file must start like a JPEG, PNG, WebP, AVIF or GIF (the Content-Type is ignored), and
 *     its size is read from the file itself.
 */

export const MAX_REDIRECTS = 3;
export const FETCH_TIMEOUT_MS = 15_000;
export const MAX_IMAGE_BYTES = IMAGE_LIMIT;
const MAX_DIMENSION = 20_000;

export interface FetchedImage {
  bytes: Uint8Array;
  mime: ImageMime;
  width: number;
  height: number;
}

const refuse = (message: string) => new ToolError('invalid', message);

// ── Addresses ─────────────────────────────────────────────────────────────

/** [network, prefix length] in IPv4 that are not the public internet. */
const BLOCKED_V4: [string, number][] = [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata (169.254.169.254)
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4] // reserved, broadcast
];

/** [network, prefix length] in IPv6 that are not the public internet. */
const BLOCKED_V6: [string, number][] = [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['100::', 64], // discard
  ['2001::', 23], // IETF protocol assignments (Teredo and friends)
  ['2001:db8::', 32], // documentation
  ['fc00::', 7], // unique local (includes the fd00:ec2::254 metadata address)
  ['fe80::', 10], // link-local
  ['fec0::', 10], // site-local (deprecated)
  ['ff00::', 8] // multicast
];

function v4ToNumber(address: string): number {
  return address.split('.').reduce((n, part) => n * 256 + Number(part), 0);
}

function inV4(address: number, [network, bits]: [string, number]): boolean {
  if (bits === 0) return true;
  const mask = bits === 32 ? 0xffffffff : (~0 << (32 - bits)) >>> 0;
  return (address & mask) >>> 0 === (v4ToNumber(network) & mask) >>> 0;
}

/** An IPv6 address (any notation, IPv4 tail included) as a 128-bit number. */
export function v6ToBigInt(address: string): bigint {
  let text = address.toLowerCase().split('%')[0]!;
  // A dotted IPv4 tail ("::ffff:127.0.0.1") becomes two hextets.
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (tail) {
    const n = v4ToNumber(tail[1]!);
    text = `${text.slice(0, -tail[1]!.length)}${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const [head, rest] = text.includes('::') ? text.split('::') : [text, null];
  const left = head ? head.split(':') : [];
  const right = rest ? rest.split(':') : [];
  const fill =
    rest === null ? [] : Array.from({ length: 8 - left.length - right.length }, () => '0');
  const parts = [...left, ...fill, ...right];
  if (parts.length !== 8) throw refuse('That address is not valid.');
  return parts.reduce((n, part) => (n << 16n) | BigInt(Number.parseInt(part || '0', 16)), 0n);
}

function inV6(address: bigint, [network, bits]: [string, number]): boolean {
  const shift = BigInt(128 - bits);
  return address >> shift === v6ToBigInt(network) >> shift;
}

function v4FromBigInt(value: bigint): number {
  return Number(value & 0xffffffffn);
}

/** True for an address an outside URL may lead to. */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const n = v4ToNumber(address);
    return !BLOCKED_V4.some((range) => inV4(n, range));
  }
  if (family !== 6) return false;
  const n = v6ToBigInt(address);
  // IPv4 inside IPv6: mapped (::ffff:a.b.c.d), compatible (::a.b.c.d), NAT64 (64:ff9b::a.b.c.d)
  // and 6to4 (2002:aabb:ccdd::): judged by the IPv4 address they carry.
  if (
    n >> 32n === 0xffffn ||
    (n >> 32n === 0n && n > 1n) ||
    n >> 32n === 0x64ff9b0000000000000000n
  ) {
    return isPublicAddress(v4String(v4FromBigInt(n)));
  }
  if (n >> 112n === 0x2002n) return isPublicAddress(v4String(Number((n >> 80n) & 0xffffffffn)));
  return !BLOCKED_V6.some((range) => inV6(n, range));
}

function v4String(n: number): string {
  return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

// ── URLs ──────────────────────────────────────────────────────────────────

/** Parses and checks one URL (the first or a redirect target); resolves its host. */
export async function checkUrl(raw: string, base?: URL): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    throw refuse('That is not a valid URL.');
  }
  if (url.protocol !== 'https:') throw refuse('Only https:// image URLs are allowed.');
  if (url.username || url.password)
    throw refuse('The URL must not contain a user name or password.');
  if (url.port && url.port !== '443')
    throw refuse('Only the standard https port (443) is allowed.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host) throw refuse('The URL has no host.');

  let addresses: string[];
  if (isIP(host)) addresses = [host];
  else {
    try {
      addresses = (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);
    } catch {
      throw refuse(`The host ${host} could not be found.`);
    }
  }
  if (addresses.length === 0) throw refuse(`The host ${host} could not be found.`);
  if (!addresses.every(isPublicAddress)) {
    throw refuse(`The host ${host} is not on the public internet, so it cannot be fetched.`);
  }
  return url;
}

// ── Pinned connections ────────────────────────────────────────────────────

/** Set on the error when a connection would reach a non-public address. */
const NOT_PUBLIC = 'E_NOT_PUBLIC_ADDRESS';

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number
) => void;

/**
 * The DNS lookup every download connection uses (redirect hops included): the same answer that
 * is checked is the one connected to, so a host cannot resolve to a public address for the check
 * and to a private one for the connection (DNS rebinding).
 */
export function safeLookup(hostname: string, options: LookupOptions, callback: LookupCallback) {
  lookupCallback(hostname, { ...options, all: true, verbatim: true }, (error, found) => {
    const all = options.all === true;
    if (error) return all ? callback(error, []) : callback(error, '', 0);
    const addresses = found as LookupAddress[];
    if (addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address))) {
      const refused: NodeJS.ErrnoException = Object.assign(
        new Error(`${hostname} is not on the public internet.`),
        { code: NOT_PUBLIC }
      );
      return all ? callback(refused, []) : callback(refused, '', 0);
    }
    if (all) return callback(null, addresses);
    callback(null, addresses[0]!.address, addresses[0]!.family);
  });
}

let agent: Agent | null = null;
/** One connection pool for downloads, connecting only through safeLookup. */
function downloadAgent(): Agent {
  agent ??= new Agent({ connect: { lookup: safeLookup } });
  return agent;
}

/** True when a fetch failed because the connection was refused by safeLookup. */
function refusedByLookup(error: unknown): boolean {
  for (let e: unknown = error, depth = 0; e && depth < 5; depth++) {
    if ((e as { code?: unknown }).code === NOT_PUBLIC) return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Who is downloading, as image hosts ask for (Wikimedia's robot policy, for one):
 * "WebsiteAdmin-MCP/1.0 (+https://admin.example.com)", the admin's origin from ADMIN_URL.
 */
export function userAgent(adminUrl = process.env.ADMIN_URL): string {
  let origin: string | null = null;
  try {
    origin = adminUrl ? new URL(adminUrl).origin : null;
  } catch {
    origin = null;
  }
  return origin ? `WebsiteAdmin-MCP/1.0 (+${origin})` : 'WebsiteAdmin-MCP/1.0';
}

// ── Download ──────────────────────────────────────────────────────────────

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
type FetchResponse = Awaited<ReturnType<typeof pinnedFetch>>;

/** Downloads, checks and measures the image at `raw`. Throws a ToolError for the agent. */
export async function fetchImage(raw: string): Promise<FetchedImage> {
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  let url = await checkUrl(raw);
  try {
    for (let hop = 0; ; hop++) {
      const res = await pinnedFetch(url, {
        dispatcher: downloadAgent(),
        redirect: 'manual',
        signal,
        headers: {
          accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif',
          'user-agent': userAgent()
        }
      });
      if (REDIRECTS.has(res.status)) {
        await res.body?.cancel();
        if (hop >= MAX_REDIRECTS) {
          throw refuse(`The image URL redirects more than ${MAX_REDIRECTS} times.`);
        }
        const location = res.headers.get('location');
        if (!location) throw refuse('The image URL redirects without saying where.');
        url = await checkUrl(location, url);
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel();
        throw refuse(`The image URL answered ${res.status}.`);
      }
      return measure(await readCapped(res));
    }
  } catch (error) {
    if (error instanceof ToolError) throw error;
    if (refusedByLookup(error)) {
      throw refuse(
        `The host ${url.hostname} is not on the public internet, so it cannot be fetched.`
      );
    }
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw refuse(`The image took longer than ${FETCH_TIMEOUT_MS / 1000} seconds to download.`);
    }
    throw refuse('The image could not be downloaded.');
  }
}

function tooLarge(): ToolError {
  return new ToolError(
    'too_large',
    `The image is larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB; use a smaller one.`
  );
}

/** The body, read as a stream and cut off past the size limit. */
async function readCapped(res: FetchResponse): Promise<Uint8Array> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES) {
    await res.body?.cancel();
    throw tooLarge();
  }
  if (!res.body) throw refuse('The image URL returned no content.');
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

const ascii = (bytes: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...bytes.subarray(from, to));

/** The image type from the file's first bytes, or null. */
export function sniffImage(bytes: Uint8Array): ImageMime | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)) {
    return 'image/png';
  }
  const head = ascii(bytes, 0, 6);
  if (head === 'GIF87a' || head === 'GIF89a') return 'image/gif';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return 'image/webp';
  if (ascii(bytes, 4, 8) === 'ftyp') {
    // ISO media file: AVIF when its major or a compatible brand says so.
    const size = Math.min(new DataView(bytes.buffer, bytes.byteOffset).getUint32(0), bytes.length);
    const brands: string[] = [ascii(bytes, 8, 12)];
    for (let at = 16; at + 4 <= size; at += 4) brands.push(ascii(bytes, at, at + 4));
    if (brands.includes('avif') || brands.includes('avis')) return 'image/avif';
  }
  return null;
}

function measure(bytes: Uint8Array): FetchedImage {
  const mime = sniffImage(bytes);
  if (!mime) throw refuse('The file is not a JPEG, PNG, WebP, AVIF or GIF image.');
  let width: number | undefined;
  let height: number | undefined;
  try {
    ({ width, height } = imageSize(bytes));
  } catch {
    throw refuse('The image could not be read; it may be damaged.');
  }
  if (!width || !height || width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw refuse(`The image must be between 1 and ${MAX_DIMENSION} pixels on each side.`);
  }
  return { bytes, mime, width, height };
}
