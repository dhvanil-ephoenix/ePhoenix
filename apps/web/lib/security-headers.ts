/**
 * Security headers for every response (next.config.ts headers()). Built from the environment at
 * build/start time:
 * - frame-ancestors allows the site itself and the admin (its live preview iframe);
 * - images, videos and fetches may come from the Supabase Storage host;
 * - frames may come from the embed hosts embedSource() allows (video players, maps, scheduling and
 *   forms); a test keeps the two lists in step;
 * - Google Analytics / Tag Manager hosts are allowed only on production, the only place those
 *   scripts are rendered.
 * Scripts and styles need 'unsafe-inline': pages are prerendered and shared by every visitor, so a
 * per-request nonce is not possible, and Next.js inlines its bootstrap and font CSS. 'unsafe-eval'
 * is added in development only (React's dev tooling needs it).
 */

export interface CspOptions {
  adminUrl?: string | null;
  supabaseUrl?: string | null;
  analytics: boolean;
  development: boolean;
}

const GOOGLE = {
  script: ['https://www.googletagmanager.com'],
  connect: [
    'https://www.google-analytics.com',
    'https://*.google-analytics.com',
    'https://*.analytics.google.com',
    'https://www.googletagmanager.com'
  ],
  img: ['https://www.google-analytics.com', 'https://www.googletagmanager.com']
};

/**
 * Every origin embedSource() (@ephoenix/content) can return. Listed here, not imported, because
 * next.config.ts loads this file and cannot load the content package's TypeScript.
 */
export const EMBED_ORIGINS = [
  'https://www.youtube-nocookie.com',
  'https://player.vimeo.com',
  'https://www.google.com',
  'https://maps.google.com',
  'https://calendly.com',
  'https://*.typeform.com'
] as const;

/** The origin of an http(s) URL, or null when it is missing or not one. */
export function originOf(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy(options: CspOptions): string {
  const admin = originOf(options.adminUrl);
  const storage = originOf(options.supabaseUrl);
  const extra = (list: string[]) => (options.analytics ? list : []);
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'base-uri': ["'self'"],
    'object-src': ["'none'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'self'", ...(admin ? [admin] : [])],
    'script-src': [
      "'self'",
      "'unsafe-inline'",
      ...(options.development ? ["'unsafe-eval'"] : []),
      ...extra(GOOGLE.script)
    ],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', ...(storage ? [storage] : []), ...extra(GOOGLE.img)],
    'media-src': ["'self'", 'blob:', ...(storage ? [storage] : [])],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...(storage ? [storage] : []), ...extra(GOOGLE.connect)],
    'frame-src': ["'self'", ...EMBED_ORIGINS],
    'manifest-src': ["'self'"]
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${[...new Set(values)].join(' ')}`)
    .join('; ');
}

export function securityHeaders(options: CspOptions): { key: string; value: string }[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(options) },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value:
        'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=(), browsing-topics=()'
    }
  ];
}
