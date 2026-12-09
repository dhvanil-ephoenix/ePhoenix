import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPublicSupabaseEnv } from './env';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getPublicSupabaseEnv', () => {
  it('returns the URL and anon key when both are valid', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54721');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    expect(getPublicSupabaseEnv()).toEqual({
      url: 'http://127.0.0.1:54721',
      anonKey: 'anon-key'
    });
  });

  it('names both variables when they are missing', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', undefined);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', undefined);
    expect(() => getPublicSupabaseEnv()).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL.*NEXT_PUBLIC_SUPABASE_ANON_KEY/
    );
  });

  it('rejects a URL that is not http(s)', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'ftp://127.0.0.1:54721');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    expect(() => getPublicSupabaseEnv()).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL must be an http\(s\) URL/
    );
  });

  it('rejects a blank anon key', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54721');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '   ');
    expect(() => getPublicSupabaseEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY is not set/);
  });
});
