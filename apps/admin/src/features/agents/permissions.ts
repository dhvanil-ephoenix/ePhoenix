import { z } from 'zod';

/** What an AI agent may do. Mirrors the check on agent_grants.capabilities. */
export const CAPABILITIES = ['draft', 'publish', 'delete', 'leads', 'settings'] as const;
export type Capability = (typeof CAPABILITIES)[number];

/** The permissions an admin can switch on; drafts are always on. */
export const EXTRA_CAPABILITIES = ['publish', 'delete', 'leads', 'settings'] as const;
export type ExtraCapability = (typeof EXTRA_CAPABILITIES)[number];

export const CAPABILITY_INFO: Record<
  Capability,
  { label: string; description: string; ability: string; warning?: string }
> = {
  draft: {
    label: 'Drafts',
    description: 'Save drafts of any content. Always on; nothing goes live.',
    ability: 'save drafts'
  },
  publish: {
    label: 'Publish',
    description: 'Put changes live, now or on a schedule.',
    ability: 'publish changes to the live site'
  },
  delete: {
    label: 'Delete',
    description: 'Delete pages, items and images.',
    ability: 'delete content'
  },
  leads: {
    label: 'Leads',
    description: 'Read and update the leads inbox.',
    warning: 'Messages from the public; contains personal data.',
    ability: 'read and update leads (personal data)'
  },
  settings: {
    label: 'Settings',
    description: 'Theme, header, footer, redirects.',
    ability: 'change settings (theme, header, footer, redirects)'
  }
};

/** Known permissions only, without duplicates, always with drafts, in the fixed order. */
export function normalizeCapabilities(caps: readonly string[]): Capability[] {
  return CAPABILITIES.filter((c) => c === 'draft' || caps.includes(c));
}

/** The plain-language list for the consent page: "This agent will be able to: …". */
export function abilityLines(caps: readonly string[]): string[] {
  return [
    'read all site content',
    ...normalizeCapabilities(caps).map((c) => CAPABILITY_INFO[c].ability)
  ];
}

export const capabilitiesSchema = z
  .array(z.enum(CAPABILITIES, { error: 'Unknown permission.' }))
  .max(CAPABILITIES.length * 2)
  .transform((caps) => normalizeCapabilities(caps));

/**
 * The admin's own origin from the request headers (x-forwarded-proto + host), or null when the
 * host looks wrong. Localhost defaults to http, everything else to https.
 */
export function originFromHeaders(proto: string | null, host: string | null): string | null {
  const h = host?.trim().toLowerCase() ?? '';
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/.test(h) || h.startsWith('.') || h.includes('..')) return null;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h);
  const p = proto?.split(',')[0]?.trim().toLowerCase() || (local ? 'http' : 'https');
  if (p !== 'http' && p !== 'https') return null;
  return `${p}://${h}`;
}

/** The MCP endpoint agents connect to. */
export function mcpUrl(origin: string): string {
  return `${origin.replace(/\/+$/, '')}/api/mcp`;
}

/**
 * A URL split around its host so the host can be shown in bold (to spot look-alike domains).
 * Null when it does not parse; show it as plain text then.
 */
export function splitUrlHost(url: string): { before: string; host: string; after: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.host;
  if (!host) return null;
  const at = url.toLowerCase().indexOf(host.toLowerCase());
  if (at < 0) return null;
  return {
    before: url.slice(0, at),
    host: url.slice(at, at + host.length),
    after: url.slice(at + host.length)
  };
}

/** The name to store for an OAuth client: its own name, else its website's host, else a neutral one. */
export function clientDisplayName(client: { name?: string | null; uri?: string | null }): string {
  const name = client.name?.trim();
  if (name) return name.slice(0, 200);
  const host = client.uri ? splitUrlHost(client.uri)?.host : undefined;
  return host ? host.slice(0, 200) : 'AI agent';
}
