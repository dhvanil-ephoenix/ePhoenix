import { z } from 'zod';

const publicEnvSchema = z.object({
  url: z.url({
    protocol: /^https?$/,
    error: 'NEXT_PUBLIC_SUPABASE_URL must be an http(s) URL, e.g. http://127.0.0.1:54721'
  }),
  anonKey: z
    .string({ error: 'NEXT_PUBLIC_SUPABASE_ANON_KEY is not set' })
    .trim()
    .min(1, 'NEXT_PUBLIC_SUPABASE_ANON_KEY is not set')
});

export interface PublicSupabaseEnv {
  url: string;
  anonKey: string;
}

/**
 * Supabase URL and anon key, validated. The variables are read by their full
 * names so Next.js can inline them into browser bundles.
 *
 * @throws Error listing every missing or invalid variable.
 */
export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  const parsed = publicEnvSchema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  });
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => issue.message).join('; ');
    throw new Error(
      `Invalid Supabase environment: ${problems}. Copy .env.example into the app's .env.local and fill it from \`pnpm db:status\`.`
    );
  }
  return parsed.data;
}
