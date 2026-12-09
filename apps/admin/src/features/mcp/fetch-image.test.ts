import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const dns = vi.hoisted(() => ({
  lookup: vi.fn<(host: string, opts: unknown) => Promise<{ address: string; family: number }[]>>()
}));
vi.mock('node:dns/promises', () => ({ lookup: dns.lookup, default: { lookup: dns.lookup } }));
const dnsCallback = vi.hoisted(() => ({
  lookup:
    vi.fn<
      (
        host: string,
        opts: unknown,
        cb: (error: Error | null, addresses: { address: string; family: number }[]) => void
      ) => void
    >()
}));
vi.mock('node:dns', () => ({ lookup: dnsCallback.lookup, default: dnsCallback }));
const net = vi.hoisted(() => ({
  fetch: vi.fn<(url: URL, init: Record<string, unknown>) => Promise<Response>>(),
  agents: [] as unknown[]
}));
vi.mock('undici', () => ({
  fetch: net.fetch,
  Agent: class {
    constructor(readonly options: unknown) {
      net.agents.push(options);
    }
  }
}));

const { fetchImage, isPublicAddress, safeLookup, sniffImage, userAgent, MAX_IMAGE_BYTES } =
  await import('./fetch-image');
const { ToolError } = await import('./tool');

/** A 3×2 PNG header (signature + IHDR): enough for sniffing and image-size. */
function png(width = 3, height = 2): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes.set([8, 6, 0, 0, 0], 24);
  return bytes;
}

const fetchMock = net.fetch;

function image(bytes: Uint8Array, headers: Record<string, string> = {}): Response {
  return new Response(bytes as Uint8Array<ArrayBuffer>, { status: 200, headers });
}
function redirect(location: string, status = 302): Response {
  return new Response(null, { status, headers: { location } });
}

beforeEach(() => {
  dns.lookup.mockReset();
  dns.lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
  fetchMock.mockReset();
  dnsCallback.lookup.mockReset();
});

async function refusal(url: string): Promise<InstanceType<typeof ToolError>> {
  try {
    await fetchImage(url);
  } catch (error) {
    if (error instanceof ToolError) return error;
    throw error;
  }
  throw new Error('Expected a refusal.');
}

describe('isPublicAddress', () => {
  it.each([
    '10.1.2.3',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fe80::1',
    'fc00::1',
    'fd00:ec2::254',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:10.0.0.1',
    '::ffff:169.254.169.254',
    '64:ff9b::a00:1',
    '2002:c0a8:0101::1',
    '2001:db8::1'
  ])('refuses %s', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each(['93.184.216.34', '8.8.8.8', '172.32.0.1', '2606:4700::1111', '::ffff:8.8.8.8'])(
    'allows %s',
    (address) => {
      expect(isPublicAddress(address)).toBe(true);
    }
  );

  it('refuses anything that is not an address', () => {
    expect(isPublicAddress('example.com')).toBe(false);
  });
});

describe('fetchImage', () => {
  it('downloads, sniffs and measures a public image', async () => {
    fetchMock.mockResolvedValue(image(png(), { 'content-type': 'text/html' }));
    const result = await fetchImage('https://cdn.example.com/a.png');
    expect(result).toMatchObject({ mime: 'image/png', width: 3, height: 2 });
    expect(dns.lookup).toHaveBeenCalledWith('cdn.example.com', { all: true, verbatim: true });
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ redirect: 'manual' });
    const headers = fetchMock.mock.calls[0]![1].headers as Record<string, string>;
    expect(headers['user-agent']).toMatch(/^WebsiteAdmin-MCP\/1\.0/);
  });

  it('names the site in its User-Agent', () => {
    expect(userAgent('https://admin.example.com/dashboard')).toBe(
      'WebsiteAdmin-MCP/1.0 (+https://admin.example.com)'
    );
    expect(userAgent(undefined)).toBe('WebsiteAdmin-MCP/1.0');
    expect(userAgent('not a url')).toBe('WebsiteAdmin-MCP/1.0');
  });

  it('connects through the pinned lookup on every hop', async () => {
    fetchMock.mockResolvedValueOnce(redirect('/next')).mockResolvedValueOnce(image(png()));
    await fetchImage('https://cdn.example.com/a.png');
    const [first, second] = fetchMock.mock.calls.map(([, init]) => init.dispatcher);
    expect(first).toBeDefined();
    expect(second).toBe(first);
    expect(net.agents).toContainEqual({ connect: { lookup: safeLookup } });
  });

  it('refuses when the connection lookup answers a private address (DNS rebinding)', async () => {
    const refusedAtConnect = Object.assign(new TypeError('fetch failed'), {
      cause: Object.assign(new Error('not public'), { code: 'E_NOT_PUBLIC_ADDRESS' })
    });
    fetchMock.mockRejectedValueOnce(refusedAtConnect);
    expect((await refusal('https://rebind.example.com/a.png')).message).toMatch(
      /rebind\.example\.com is not on the public internet/
    );
  });

  it('refuses http and other schemes', async () => {
    expect((await refusal('http://cdn.example.com/a.png')).message).toMatch(/Only https/);
    expect((await refusal('file:///etc/passwd')).message).toMatch(/Only https/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses credentials and other ports', async () => {
    expect((await refusal('https://user:pw@cdn.example.com/a.png')).message).toMatch(/password/);
    expect((await refusal('https://cdn.example.com:8443/a.png')).message).toMatch(/port/);
  });

  it('refuses a host that resolves to a private IPv4 address', async () => {
    dns.lookup.mockResolvedValue([
      { address: '93.184.216.34', family: 4 },
      { address: '10.0.0.5', family: 4 }
    ]);
    expect((await refusal('https://internal.example.com/a.png')).message).toMatch(
      /not on the public internet/
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses private IPv6 and IPv4-mapped IPv6, by name or literal', async () => {
    dns.lookup.mockResolvedValue([{ address: 'fd12::1', family: 6 }]);
    expect((await refusal('https://v6.example.com/a.png')).kind).toBe('invalid');
    dns.lookup.mockResolvedValue([{ address: '::ffff:127.0.0.1', family: 6 }]);
    expect((await refusal('https://mapped.example.com/a.png')).message).toMatch(/public internet/);
    expect((await refusal('https://[::ffff:169.254.169.254]/latest')).message).toMatch(
      /public internet/
    );
    expect((await refusal('https://127.0.0.1/a.png')).message).toMatch(/public internet/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a redirect to a private host, checking every hop', async () => {
    fetchMock.mockResolvedValueOnce(redirect('https://metadata.internal/latest'));
    dns.lookup
      .mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }])
      .mockResolvedValueOnce([{ address: '169.254.169.254', family: 4 }]);
    expect((await refusal('https://cdn.example.com/a.png')).message).toMatch(/public internet/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses a redirect to http', async () => {
    fetchMock.mockResolvedValueOnce(redirect('http://cdn.example.com/a.png', 301));
    expect((await refusal('https://cdn.example.com/a.png')).message).toMatch(/Only https/);
  });

  it('follows up to three redirects and refuses the fourth', async () => {
    fetchMock
      .mockResolvedValueOnce(redirect('/1'))
      .mockResolvedValueOnce(redirect('/2'))
      .mockResolvedValueOnce(redirect('/3'))
      .mockResolvedValueOnce(image(png()));
    expect((await fetchImage('https://cdn.example.com/a.png')).mime).toBe('image/png');
    expect(fetchMock.mock.calls[3]![0].toString()).toBe('https://cdn.example.com/3');

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(redirect('/again'));
    expect((await refusal('https://cdn.example.com/a.png')).message).toMatch(
      /redirects more than 3 times/
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('refuses a body over the limit, by header or while streaming', async () => {
    fetchMock.mockResolvedValueOnce(
      image(png(), { 'content-length': String(MAX_IMAGE_BYTES + 1) })
    );
    expect((await refusal('https://cdn.example.com/big.png')).kind).toBe('too_large');

    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        if (sent > 12) controller.close();
        else controller.enqueue(sent === 1 ? png() : chunk);
      }
    });
    fetchMock.mockResolvedValueOnce(new Response(stream, { status: 200 }));
    expect((await refusal('https://cdn.example.com/stream.png')).kind).toBe('too_large');
    expect(sent).toBeLessThanOrEqual(12);
  });

  it('refuses a file whose first bytes are not an image, whatever its Content-Type', async () => {
    const html = new TextEncoder().encode('<!doctype html><html><body>hi</body></html>');
    fetchMock.mockResolvedValue(image(html, { 'content-type': 'image/png' }));
    expect((await refusal('https://cdn.example.com/a.png')).message).toMatch(
      /not a JPEG, PNG, WebP, AVIF or GIF/
    );
  });

  it('refuses an error status and a timeout', async () => {
    fetchMock.mockResolvedValueOnce(new Response('nope', { status: 404 }));
    expect((await refusal('https://cdn.example.com/a.png')).message).toMatch(/answered 404/);
    fetchMock.mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));
    expect((await refusal('https://cdn.example.com/a.png')).message).toMatch(/15 seconds/);
  });
});

const pad = (head: number[]) => {
  const bytes = new Uint8Array(32);
  bytes.set(head);
  return bytes;
};
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));

function lookupWith(addresses: string[], all: boolean) {
  dnsCallback.lookup.mockImplementation((_host, _opts, cb) =>
    cb(
      null,
      addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }))
    )
  );
  return new Promise<{ error: NodeJS.ErrnoException | null; address: unknown; family?: number }>(
    (resolve) =>
      safeLookup('host.example.com', { all }, (error, address, family) =>
        resolve({ error, address, family })
      )
  );
}

describe('safeLookup', () => {
  it('answers with public addresses, in both callback forms', async () => {
    expect(await lookupWith(['93.184.216.34'], false)).toEqual({
      error: null,
      address: '93.184.216.34',
      family: 4
    });
    expect((await lookupWith(['93.184.216.34', '2606:4700::1111'], true)).address).toHaveLength(2);
    expect(dnsCallback.lookup).toHaveBeenCalledWith(
      'host.example.com',
      { all: true, verbatim: true },
      expect.any(Function)
    );
  });

  it('refuses when any answer is private', async () => {
    const result = await lookupWith(['93.184.216.34', '10.0.0.1'], false);
    expect(result.error?.code).toBe('E_NOT_PUBLIC_ADDRESS');
    expect(result.address).toBe('');
    expect((await lookupWith(['::ffff:127.0.0.1'], true)).error?.code).toBe('E_NOT_PUBLIC_ADDRESS');
  });
});

describe('sniffImage', () => {
  it('knows the five accepted types', () => {
    expect(sniffImage(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImage(png())).toBe('image/png');
    expect(sniffImage(pad(text('GIF89a')))).toBe('image/gif');
    expect(sniffImage(pad([...text('RIFF'), 0, 0, 0, 0, ...text('WEBP')]))).toBe('image/webp');
    expect(sniffImage(pad([0, 0, 0, 24, ...text('ftypavif'), 0, 0, 0, 0, ...text('mif1')]))).toBe(
      'image/avif'
    );
  });

  it('refuses other files', () => {
    expect(sniffImage(pad([0, 0, 0, 24, ...text('ftypisom')]))).toBeNull();
    expect(sniffImage(pad(text('%PDF-1.7')))).toBeNull();
    expect(sniffImage(new Uint8Array(4))).toBeNull();
  });
});
