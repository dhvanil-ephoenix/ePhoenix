import { beforeEach, describe, expect, it, vi } from 'vitest';

// next/navigation's redirect() throws to stop rendering; mirror that.
class RedirectError extends Error {
  constructor(readonly url: string) {
    super(`NEXT_REDIRECT ${url}`);
  }
}

type UserResult = { data: { user: { id: string; email: string } | null } };
type AdminResult = { data: { role: string } | null; error: { message: string } | null };

const mocks = vi.hoisted(() => ({
  getUser: vi.fn<() => Promise<UserResult>>(),
  // Called with the table, the filtered column and its value.
  maybeSingle: vi.fn<(table: string, column: string, value: string) => Promise<AdminResult>>()
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  }
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: mocks.getUser },
    from: (table: string) => ({
      select: () => ({
        eq: (column: string, value: string) => ({
          maybeSingle: () => mocks.maybeSingle(table, column, value)
        })
      })
    })
  })
}));

const { requireAdmin } = await import('./auth');

const admin = { id: '00000000-0000-4000-8000-000000000001', email: 'admin@local.test' };

describe('requireAdmin', () => {
  beforeEach(() => {
    mocks.getUser.mockReset();
    mocks.maybeSingle.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('sends a signed-out visitor to /logout', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });
    await expect(requireAdmin()).rejects.toMatchObject({ url: '/logout' });
    expect(mocks.maybeSingle).not.toHaveBeenCalled();
  });

  it('signs out a user who has no admins row, with the not-admin notice', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: admin } });
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(requireAdmin()).rejects.toMatchObject({ url: '/logout?error=not-admin' });
    expect(mocks.maybeSingle).toHaveBeenCalledWith('admins', 'user_id', admin.id);
  });

  it('returns the user and role for an admin', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: admin } });
    mocks.maybeSingle.mockResolvedValue({ data: { role: 'owner' }, error: null });
    await expect(requireAdmin()).resolves.toMatchObject({ user: admin, role: 'owner' });
  });

  it('retries a failed lookup once before succeeding', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: admin } });
    mocks.maybeSingle
      .mockResolvedValueOnce({ data: null, error: { message: 'network' } })
      .mockResolvedValueOnce({ data: { role: 'editor' }, error: null });
    await expect(requireAdmin()).resolves.toMatchObject({ role: 'editor' });
    expect(mocks.maybeSingle).toHaveBeenCalledTimes(2);
  });

  it('does not sign out on a lookup that keeps failing', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: admin } });
    mocks.maybeSingle.mockResolvedValue({ data: null, error: { message: 'network' } });
    await expect(requireAdmin()).rejects.toThrow('Could not verify admin access');
  });
});
