import { describe, expect, it } from 'vitest';
import { embedSource } from '@ephoenix/content';
import {
  contentSecurityPolicy,
  EMBED_ORIGINS,
  originOf,
  securityHeaders
} from './security-headers';

const directive = (csp: string, name: string) =>
  csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? '';

describe('contentSecurityPolicy', () => {
  const base = {
    adminUrl: 'https://admin.acme.example/dashboard',
    supabaseUrl: 'https://abc.supabase.co',
    analytics: false,
    development: false
  };

  it('lets the admin frame the site for its live preview', () => {
    expect(directive(contentSecurityPolicy(base), 'frame-ancestors')).toBe(
      "frame-ancestors 'self' https://admin.acme.example"
    );
  });

  it('allows Supabase Storage for images and fetches', () => {
    const csp = contentSecurityPolicy(base);
    expect(directive(csp, 'img-src')).toContain('https://abc.supabase.co');
    expect(directive(csp, 'connect-src')).toContain('https://abc.supabase.co');
  });

  it('plays videos from Supabase Storage', () => {
    expect(directive(contentSecurityPolicy(base), 'media-src')).toBe(
      "media-src 'self' blob: https://abc.supabase.co"
    );
  });

  it('frames every host an embed may come from, and nothing else', () => {
    const frames = directive(contentSecurityPolicy(base), 'frame-src').split(' ').slice(1);
    const allowed = (src: string) => {
      const { origin, hostname } = new URL(src);
      return frames.some((f) =>
        f.startsWith('https://*.') ? hostname.endsWith(f.slice('https://*'.length)) : f === origin
      );
    };
    const embeds = [
      embedSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'video'),
      embedSource('https://vimeo.com/76979871', 'video'),
      embedSource('https://www.google.com/maps/embed?pb=x', 'embed'),
      embedSource('https://maps.google.com/maps/embed?pb=x', 'embed'),
      embedSource('https://calendly.com/someone/intro', 'embed'),
      embedSource('https://acme.typeform.com/to/abc123', 'embed'),
      embedSource('https://form.typeform.com/to/abc123', 'embed')
    ];
    for (const src of embeds) {
      expect(src).not.toBeNull();
      expect(allowed(src!) ? src : `not framed: ${src}`).toBe(src);
    }
    expect(frames).toEqual(["'self'", ...EMBED_ORIGINS]);
  });

  it('adds Google hosts only when analytics is enabled', () => {
    expect(contentSecurityPolicy(base)).not.toMatch(/googletagmanager|google-analytics/);
    const csp = contentSecurityPolicy({ ...base, analytics: true });
    expect(directive(csp, 'script-src')).toContain('https://www.googletagmanager.com');
    expect(directive(csp, 'connect-src')).toContain('https://*.google-analytics.com');
  });

  it("adds 'unsafe-eval' in development only", () => {
    expect(contentSecurityPolicy(base)).not.toContain('unsafe-eval');
    expect(contentSecurityPolicy({ ...base, development: true })).toContain("'unsafe-eval'");
  });

  it('locks down objects, base URI and form targets', () => {
    const csp = contentSecurityPolicy(base);
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
  });

  it('ignores invalid URLs', () => {
    expect(
      directive(
        contentSecurityPolicy({ ...base, adminUrl: 'javascript:alert(1)', supabaseUrl: null }),
        'frame-ancestors'
      )
    ).toBe("frame-ancestors 'self'");
    expect(originOf('ftp://x')).toBeNull();
  });
});

describe('securityHeaders', () => {
  it('sends nosniff, the referrer policy and a permissions policy', () => {
    const headers = Object.fromEntries(
      securityHeaders({ analytics: false, development: false }).map((h) => [h.key, h.value])
    );
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['Permissions-Policy']).toContain('camera=()');
    expect(headers).not.toHaveProperty('X-Frame-Options');
  });
});
