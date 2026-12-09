import type { NextConfig } from 'next';
import type { RemotePattern } from 'next/dist/shared/lib/image-config';
import { securityHeaders } from './lib/security-headers';

/**
 * next/image may load only public objects from the Supabase Storage host configured in
 * NEXT_PUBLIC_SUPABASE_URL. The local Supabase stack runs on a loopback address, which Next.js
 * blocks by default; it is allowed only when the configured host itself is loopback.
 */
function storageImages(): { remotePatterns: RemotePattern[]; dangerouslyAllowLocalIP: boolean } {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return { remotePatterns: [], dangerouslyAllowLocalIP: false };
  const url = new URL(raw);
  const protocol = url.protocol === 'https:' ? 'https' : 'http';
  return {
    remotePatterns: [
      {
        protocol,
        hostname: url.hostname,
        port: url.port,
        pathname: '/storage/v1/object/public/**',
        search: ''
      }
    ],
    dangerouslyAllowLocalIP: ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  };
}

const nextConfig: NextConfig = {
  // A separate build folder for side-by-side checks (NEXT_DIST_DIR=.next-check), so a check
  // build never replaces the .next folder of the running server.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // `use cache` + cacheTag/cacheLife for every database read.
  cacheComponents: true,
  // Off: the dynamic pages await params outside <Suspense> (each URL gets its own ISR entry and
  // generateMetadata sets real 404s). With it on, a publish that expires every tag made those
  // routes regenerate an App Shell with unknown params and fail with 500 (NEXT_STATIC_GEN_BAILOUT).
  partialPrefetching: false,
  // Workspace packages are consumed as TypeScript source.
  transpilePackages: ['@ephoenix/db', '@ephoenix/content', '@ephoenix/seo'],
  poweredByHeader: false,
  reactStrictMode: true,
  // Every visitor gets the <title> and meta tags in <head>, not streamed into <body>: Lighthouse
  // (no longer "Chrome-Lighthouse" in its user agent) and other crawlers read them only there.
  htmlLimitedBots: /.*/,
  experimental: {
    // The stylesheets go into the page as <style> (production builds), so the first paint never
    // waits on separate CSS requests; on a slow phone these held back the hero's photo (LCP).
    inlineCss: true
  },
  // The proxy owns trailing-slash and case canonicalisation (one 308 hop, combined with redirects).
  skipTrailingSlashRedirect: true,
  images: {
    ...storageImages(),
    formats: ['image/avif', 'image/webp']
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders({
          adminUrl: process.env.NEXT_PUBLIC_ADMIN_URL,
          supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
          analytics: process.env.NEXT_PUBLIC_SITE_ENV === 'production',
          development: process.env.NODE_ENV !== 'production'
        })
      }
    ];
  }
};

export default nextConfig;
