import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSiteSettings: vi.fn<() => Promise<{ name: string }>>()
}));

vi.mock('server-only', () => ({}));
vi.mock('@ephoenix/db/public', () => ({ createPublicClient: () => ({}) }));
vi.mock('@ephoenix/db/queries', () => ({ getSiteSettings: mocks.getSiteSettings }));

const { adminTitle, getSiteName } = await import('./site-settings');

describe('getSiteName', () => {
  beforeEach(() => {
    mocks.getSiteSettings.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('returns the name stored in site_settings', async () => {
    mocks.getSiteSettings.mockResolvedValue({ name: 'Example Studio' });
    await expect(getSiteName()).resolves.toBe('Example Studio');
  });

  it('returns null when the read fails', async () => {
    mocks.getSiteSettings.mockRejectedValue(new Error('Site settings are missing'));
    await expect(getSiteName()).resolves.toBeNull();
  });

  it('returns null for a blank name', async () => {
    mocks.getSiteSettings.mockResolvedValue({ name: '   ' });
    await expect(getSiteName()).resolves.toBeNull();
  });
});

describe('adminTitle', () => {
  it('appends Admin to the site name', () => {
    expect(adminTitle('Example Studio')).toBe('Example Studio Admin');
  });

  it('falls back to neutral copy without a name', () => {
    expect(adminTitle(null)).toBe('Admin');
  });
});
