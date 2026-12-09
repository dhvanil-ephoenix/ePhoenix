import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = { enabled: false, cookie: undefined as string | undefined };
const cookieGet = vi.fn<() => { value: string } | undefined>(() =>
  state.cookie === undefined ? undefined : { value: state.cookie }
);
vi.mock('next/headers', () => ({
  draftMode: async () => ({ isEnabled: state.enabled }),
  cookies: async () => ({ get: cookieGet })
}));
const getPreviewDrafts = vi.fn<(...args: unknown[]) => Promise<unknown[]>>();
vi.mock('@ephoenix/db/queries', () => ({
  getPreviewDrafts: (...args: unknown[]) => getPreviewDrafts(...args)
}));
vi.mock('@ephoenix/db/public', () => ({ createPublicClient: () => ({}) }));

const { currentDrafts, findDraft, getPreviewToken } = await import('./preview');

const TOKEN = 'b'.repeat(64);

describe('getPreviewToken', () => {
  beforeEach(() => {
    cookieGet.mockClear();
    getPreviewDrafts.mockReset();
  });

  it('does not read cookies outside draft mode', async () => {
    state.enabled = false;
    state.cookie = TOKEN;
    expect(await getPreviewToken()).toBeNull();
    expect(cookieGet).not.toHaveBeenCalled();
  });

  it('returns a well-formed token in draft mode', async () => {
    state.enabled = true;
    state.cookie = TOKEN;
    expect(await getPreviewToken()).toBe(TOKEN);
  });

  it.each([undefined, '', 'x'.repeat(64), `${TOKEN}0`, "'; drop table x; --"])(
    'ignores the tampered cookie %j',
    async (value) => {
      state.enabled = true;
      state.cookie = value;
      expect(await getPreviewToken()).toBeNull();
    }
  );

  it('loads drafts only with a valid token', async () => {
    state.enabled = true;
    state.cookie = TOKEN;
    getPreviewDrafts.mockResolvedValue([
      { entity_type: 'global', entity_key: 'footer', payload: { a: 1 } }
    ]);
    expect(await currentDrafts()).toEqual([
      { entity_type: 'global', entity_key: 'footer', payload: { a: 1 } }
    ]);
    expect(getPreviewDrafts).toHaveBeenCalledWith({}, TOKEN);

    state.enabled = false;
    getPreviewDrafts.mockClear();
    expect(await currentDrafts()).toEqual([]);
    expect(getPreviewDrafts).not.toHaveBeenCalled();
  });
});

describe('findDraft', () => {
  it('matches type and key', () => {
    const drafts = [
      { entity_type: 'global', entity_key: 'footer', payload: 1 },
      { entity_type: 'global', entity_key: 'header_nav', payload: 2 }
    ];
    expect(findDraft(drafts, 'global', 'header_nav')).toBe(2);
    expect(findDraft(drafts, 'site_settings', 'singleton')).toBeUndefined();
  });
});
