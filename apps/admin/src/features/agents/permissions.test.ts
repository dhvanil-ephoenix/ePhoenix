import { describe, expect, it } from 'vitest';
import {
  abilityLines,
  capabilitiesSchema,
  clientDisplayName,
  mcpUrl,
  normalizeCapabilities,
  originFromHeaders,
  splitUrlHost
} from './permissions';

describe('normalizeCapabilities', () => {
  it('always includes drafts, drops unknowns and duplicates, and keeps a fixed order', () => {
    expect(normalizeCapabilities([])).toEqual(['draft']);
    expect(normalizeCapabilities(['settings', 'publish', 'publish', 'users'])).toEqual([
      'draft',
      'publish',
      'settings'
    ]);
  });
});

describe('abilityLines', () => {
  it('starts with reading content and saving drafts', () => {
    expect(abilityLines([])).toEqual(['read all site content', 'save drafts']);
  });

  it('adds the chosen extras in order', () => {
    expect(abilityLines(['leads', 'publish'])).toEqual([
      'read all site content',
      'save drafts',
      'publish changes to the live site',
      'read and update leads (personal data)'
    ]);
  });
});

describe('capabilitiesSchema', () => {
  it('normalises a valid list', () => {
    expect(capabilitiesSchema.parse(['delete'])).toEqual(['draft', 'delete']);
  });

  it('rejects unknown permissions', () => {
    expect(capabilitiesSchema.safeParse(['users']).success).toBe(false);
    expect(capabilitiesSchema.safeParse('publish').success).toBe(false);
  });
});

describe('originFromHeaders', () => {
  it('uses the forwarded protocol and the host', () => {
    expect(originFromHeaders('https', 'admin.example.com')).toBe('https://admin.example.com');
    expect(originFromHeaders('https,http', 'admin.example.com')).toBe('https://admin.example.com');
  });

  it('defaults to http on localhost and https elsewhere', () => {
    expect(originFromHeaders(null, 'localhost:3100')).toBe('http://localhost:3100');
    expect(originFromHeaders(null, 'admin.example.com')).toBe('https://admin.example.com');
  });

  it('rejects odd hosts and protocols', () => {
    expect(originFromHeaders('https', null)).toBeNull();
    expect(originFromHeaders('https', 'evil.com/path')).toBeNull();
    expect(originFromHeaders('https', 'a@b.com')).toBeNull();
    expect(originFromHeaders('javascript', 'admin.example.com')).toBeNull();
  });
});

describe('mcpUrl', () => {
  it('appends /api/mcp', () => {
    expect(mcpUrl('https://admin.example.com')).toBe('https://admin.example.com/api/mcp');
    expect(mcpUrl('https://admin.example.com/')).toBe('https://admin.example.com/api/mcp');
  });
});

describe('splitUrlHost', () => {
  it('splits around the host', () => {
    expect(splitUrlHost('https://claude.ai/api/mcp/auth_callback')).toEqual({
      before: 'https://',
      host: 'claude.ai',
      after: '/api/mcp/auth_callback'
    });
    expect(splitUrlHost('http://localhost:6274/callback')).toEqual({
      before: 'http://',
      host: 'localhost:6274',
      after: '/callback'
    });
  });

  it('returns null for something that is not a URL with a host', () => {
    expect(splitUrlHost('not a url')).toBeNull();
    expect(splitUrlHost('cursor:callback')).toBeNull();
  });
});

describe('clientDisplayName', () => {
  it('prefers the client name, then its website host', () => {
    expect(clientDisplayName({ name: '  Claude  ', uri: 'https://claude.ai' })).toBe('Claude');
    expect(clientDisplayName({ name: '', uri: 'https://cursor.com/x' })).toBe('cursor.com');
    expect(clientDisplayName({ name: null, uri: null })).toBe('AI agent');
  });
});
