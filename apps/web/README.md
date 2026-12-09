# @ephoenix/web

The public site: Next.js 16 (App Router, Cache Components) with plain CSS ported from the 8B it-support template. It runs on port **3101**.

Phase 1 adds the site shell: header with mega-menu, footer, breadcrumbs, section and button primitives, the SEO core (`@ephoenix/seo`), redirects, preview and the shared not-found and error pages. The home page is a minimal shell until the page builder (Phase 2).

## What's here

| Path | What it does |
|---|---|
| `app/layout.tsx` | Root layout. Site font from `lib/fonts.ts`, brand colours from `site_settings.theme` as CSS variables on `<html>`, site-wide JSON-LD (Organization as ProfessionalService, plus WebSite), header, footer, preview bar, motion gate and skip link. |
| `app/page.tsx` | `/`: the site name and tagline, with WebPage and BreadcrumbList JSON-LD and `pageMetadata()`. |
| `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx` | Shared 404 (noindex) and error pages. `global-error` covers failures of the root layout itself and uses only the fallback tokens. |
| `app/robots.ts` | Production (`NEXT_PUBLIC_SITE_ENV=production`): allow all, list `/sitemap.xml`. Anything else: disallow all. |
| `app/sitemap.xml/route.ts`, `app/sitemaps/[name]/route.ts` | Sitemap index and its child sitemaps (`/sitemaps/pages.xml`). Sections are listed in `lib/sitemaps.ts`. |
| `app/api/preview/route.ts`, `app/api/preview/exit/route.ts` | Draft preview. See below. |
| `app/api/revalidate/route.ts` | `POST /api/revalidate`, called by publishing. See below. |
| `proxy.ts` | Redirects from the `redirects` table and URL canonicalisation. See below. |
| `components/site-header.tsx` → `header.tsx` | Loads the `header_nav` global, logo and name; the client header renders the sticky bar, mega-menu disclosures and the mobile menu (a native modal `<dialog>`). |
| `components/site-footer.tsx` → `footer.tsx` | `footer` global plus contact and socials from settings; copyright with `{year}` and `{name}`. |
| `components/breadcrumbs.tsx` | Visible breadcrumbs from the same trail as BreadcrumbList (`pageTrail()` in `lib/seo.ts`). |
| `components/section.tsx`, `button.tsx`, `smart-link.tsx` | Section primitive (light or dark ground, head with lead), pill buttons, and links that only ever render same-site paths or https:// URLs. |
| `lib/site-settings.ts`, `lib/globals.ts`, `lib/media.ts` | Cached loaders (`'use cache'` + `cacheTag`: `site-settings`, `global:<key>`, `media`) with the preview draft overlaid in draft mode. |
| `lib/site-data.ts` | Validated views of the JSON columns of `site_settings`, using the shared schemas from `@ephoenix/db`. |
| `lib/seo.ts` | Bridges settings to `@ephoenix/seo`: `pageMetadata()`, `pageJsonLd()`, `siteJsonLd()`, `pageTrail()`. |
| `lib/ui-text.ts` | Interface labels (Menu, Close, Home, …) in one place. No brand values live in components. |
| `lib/theme.ts`, `lib/fonts.ts`, `lib/motion.ts` | Brand colours, the site font and the motion gate, as before. |

## Pages and blocks (Phase 2)

- **Routes.** `/` and `app/[...path]` render pages from the page builder (`getPageByPath`); unknown paths are 404, and `generateStaticParams` prerenders every published page. Until a home page is published, `/` shows the minimal shell.
- **Renderer.** `components/blocks/sections.ts` (`renderableSections`) drops hidden sections and logs and skips unknown types or data that fails the block schema, so one bad block never breaks a page. `page-sections.tsx` renders each type with one media query per page.
- **Blocks.**
  - `hero` is the Linea hero (`components/blocks/hero.*`; see `docs/analysis/hero-proposal.md` §5): priority image with focal point, up to 3 messages on the tuned curves (slot 2 from 1440px), loops paused off screen (`hero-loops.tsx`), nothing moves with reduced motion.
  - The rest are ported from the it-support sections (`blocks.module.css`): `highlights` (inventory rows), `cards`, `process`, `text_media`, `quote`, `cta_banner` (the dark line band), `logo_wall`, `stats` (rendered on the server), `testimonials`, `faq` (native details), `team`, `rich_text` and `lead_form`.
  - The lead form is UI only (labelled fields named as on the live site, validated with `lib/lead-form.ts`); submission is wired in Phase 4.
- **Rich text.** `components/rich-text.tsx` renders Lexical state to React elements (no injected HTML). Links go through `safeLink()`; unsafe ones render as text.
- **Data.** `lib/pages.ts` and `lib/collections.ts` are cached under the publishing tags (`page:<path>`, `pages`, `testimonials`, `faqs`, `clients`, `stats`, `team`, `media`). In draft mode, page drafts (keyed by page id) and collection drafts (keyed by row id) are overlaid after validation.
- **SEO.**
  - Page metadata comes from `page.seo`, falling back to the defaults.
  - JSON-LD: WebPage typed AboutPage or ContactPage by path, or FAQPage when FAQ blocks are at least half the page. Otherwise a separate FAQPage node is added for the FAQs actually shown.
  - `/sitemaps/pages.xml` lists published pages with lastmod.
- **Social images.** `/og` and `/og/<path>` render a 1200×630 card with `next/og` from the theme colours, site name and page title. The PNG is cached under the page and settings tags. An uploaded `seo.og_image_media_id` wins.

## Services, industries, case studies and blog (Phase 3)

- **Routes.**
  - `/services/[slug]`, `/industries/[slug]`, `/case-studies/[slug]` and `/blog/[slug]`, each with `generateStaticParams` from `listSlugs`.
  - `/services`, `/industries`, `/case-studies` and `/blog` stay CMS pages built with the `collection_grid` block.
  - When a type has nothing published, the static params fall back to a placeholder slug that renders the 404, because Cache Components fails the build on an empty list.
- **Data.**
  - `lib/catalog/types.ts` mirrors the query contract.
  - `lib/catalog/source.ts` binds it to `@ephoenix/db/queries` (`satisfies CatalogSource`).
  - `lib/catalog/loaders.ts` caches every read under the publishing tags (`services`, `service:<slug>`, `case-studies`, …) and validates slugs, ids and paging first.
  - Relations and paging are pure functions in `lib/catalog/logic.ts`.
- **Detail pages** (`components/catalog/detail.tsx`):
  - Each page shows its sections, a case-study facts strip under the hero, then related internal links before a closing CTA band:
    - service → industries, case studies, posts;
    - industry → services, case studies;
    - case study → services, industry;
    - post → services.
  - Posts use the article layout: title, author or organisation, date, reading time, cover, body, tags.
- **Breadcrumbs.** Home › Services › Category (`/services#<category-slug>`, the anchor of its group on /services) › Service; Home › Industries / Case Studies / Blog › X.
- **Blog pagination.**
  - `?page=N`, paginated in SQL, with 12 posts per page.
  - The listing reads the query inside a Suspense boundary; the rest of the page stays static.
  - Each page has its own canonical (`/blog?page=2`; page 1 is `/blog`) and `<link rel="prev|next">`.
  - Invalid or out-of-range pages are 404, decided in `generateMetadata` so crawlers get the real status.
- **JSON-LD** (`lib/catalog/pages.ts`, `@ephoenix/seo`):
  - Service (provider = `#organization`, serviceType = category, no offers);
  - Article for case studies;
  - BlogPosting (author Person with `same_as`, or the organisation; publisher = `#organization`; image; mainEntityOfPage; keywords; wordCount);
  - ItemList on every listing grid.
- **Sitemaps.** `services.xml`, `industries.xml`, `case-studies.xml` and `posts.xml` from `listSlugs` (lastmod, noindex excluded).
- **Social images.** `/og/<path>` covers every detail type (`lib/og-subject.ts`). Precedence: uploaded SEO image, then the cover, then the generated card.
- **New blocks.** `collection_grid` and `case_studies` render from local schema mirrors (`components/blocks/local-blocks.ts`) until they are registered in `@ephoenix/content`; the shared schema wins automatically once it is.

## Leads, SEO tooling and security (Phase 4)

- **Lead form submit** (`app/actions/lead.ts`, `components/blocks/lead-form.tsx`). A server action used through `useActionState`, so the form also works without JavaScript. In order:
  1. the honeypot `website` field must be empty (a filled one gets a silent success);
  2. the fill-time cookie must be at least 3 s old;
  3. the fields must pass `lib/lead-form.ts`;
  4. `submit_lead(p_payload, p_ip_hash, p_secret)` stores the lead.
  - The payload carries `sourcePath` and `utm {source, medium, campaign}`, read from the same-site Referer.
  - `P0429` → "too many requests", `P0422` → field errors ("field: message"); any other error → a generic message, logged.
- **Why a cookie for the fill time.** Pages are prerendered and shared, so a per-visit timestamp cannot be put in the HTML. The proxy issues an HMAC-signed timestamp cookie (`site_lf`, httpOnly, 24 h) on a visitor's first page view instead (`lib/lead-token.ts`).
- **From settings:**
  - `seo.google_site_verification` → `metadata.verification.google`;
  - `seo.llms_intro` → `/llms.txt` (services by category, industries, case studies, posts; cached by their tags);
  - `seo.indexnow_key` → `/<key>.txt` (only a 32-hex key, through the proxy and `/api/indexnow/[key]`);
  - `analytics.ga4_id` / `gtm_id` → GA4 / GTM after interactive, on production only, ids format-checked.
- **Sitemaps** carry `<image:image>`: the hero image of pages, services and industries, and the cover of case studies and posts.
- **Headers** (`lib/security-headers.ts`, `next.config.ts`):
  - CSP: `frame-ancestors 'self'` plus `NEXT_PUBLIC_ADMIN_URL`; Supabase Storage for images and fetches; Google hosts only on production. `'unsafe-inline'` is needed because static pages cannot carry a per-request nonce.
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`.
- **Core Web Vitals.**
  - Only the first hero image (or a post's cover, its LCP) loads with high priority.
  - Every image has `sizes` and fixed dimensions or an aspect ratio.
  - The font uses `display: swap`.
  - Client components only where needed: header menus, hero loop pause, motion kit, lead form.

## Environment

Copy the root `.env.example` to `apps/web/.env.local`.

| Variable | Used by |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `@ephoenix/db/public`, and `next/image` (only the public Storage path on that host is allowed). Local values come from `pnpm db:status`. |
| `NEXT_PUBLIC_SITE_URL` | **Required.** Bare origin for canonical URLs, Open Graph and JSON-LD (production: the `www` origin, no trailing slash). |
| `NEXT_PUBLIC_SITE_ENV` | `production` makes the site indexable (robots.txt and meta robots). Any other value, or none, means noindex everywhere. |
| `REVALIDATE_SECRET` | `/api/revalidate`. **At least 32 characters.** Generate it with `openssl rand -hex 32`. |
| `LEAD_FORM_SECRET` | **At least 32 characters.** Signs the lead form's fill-time cookie (issued by the proxy on a first page view; a submit within 3 s is refused) and salts the IP hash. |
| `LEAD_SUBMIT_SECRET` | **At least 32 characters.** Sent to `submit_lead` as `p_secret`; the database keeps the same value in Vault. |
| `NEXT_PUBLIC_ADMIN_URL` | The admin's origin, allowed in the CSP `frame-ancestors` so its live preview iframe works. |

## Redirects and canonical URLs (`proxy.ts`)

- Every page request goes through `resolveRedirect()` (`lib/redirects.ts`), which gives **one** hop:
  - a path in the `redirects` table goes to its target with the stored status (301 or 308), following chains to the final target and stopping on loops;
  - otherwise a path with upper case, a trailing slash or repeated slashes gets a **308** to its canonical form.
  - The query string is kept.
- The matcher skips Next.js internals, `/api/*`, sitemaps, `robots.txt` and files with an extension.
- **Caching.** The proxy cannot use `'use cache'` tags, so the redirect map is kept in memory (`lib/redirect-store.ts`): loaded on the first request, reused for 60 seconds, and dropped at once when `/api/revalidate` receives the `redirects` tag (same Node.js process, as with `next start`). On hosts where the proxy runs separately, a publish takes effect within the 60 seconds. A failed load serves pages without redirects and retries after 10 seconds.
- `skipTrailingSlashRedirect` is on, so Next.js's own trailing-slash redirect does not add a second hop.

## Preview

1. The admin opens `/api/preview?token=<64 hex>&path=/x`.
2. The token is checked with `preview_drafts` (an unknown, expired or malformed token → 401, and nothing is set).
3. Draft mode is enabled, the token goes into the httpOnly `site_preview` cookie (SameSite=Lax, Secure on https, 30 minutes), and the editor is redirected to the path. Only a same-site path is accepted; anything else goes to `/`. The response is `no-store` with `Referrer-Policy: no-referrer`.
4. In draft mode the loaders read the cookie, fetch the draft once per request and overlay it on the live data after validating it with the same schema the admin uses. Outside draft mode no cookie is read, so pages stay static.
5. A fixed **Preview mode · Exit** bar posts to `/api/preview/exit`, which disables draft mode and clears the cookie.

## Caching and revalidation

- Cache tags: `site-settings`, `global:header_nav`, `global:footer`, `media` (and `media:<id>`), `redirects` (in-memory map, see above), `sitemap`.
- The admin calls:

  ```
  POST /api/revalidate
  x-revalidate-secret: <REVALIDATE_SECRET>
  content-type: application/json

  {"tags": ["site-settings"]}
  ```

- **How the secret is checked:** it is compared in constant time (both sides are SHA-256 hashed and compared with `crypto.timingSafeEqual`).
- **Body rules:** 1–20 tags, each matching `^[a-z0-9:-]{1,64}$`, with a 4 KB limit.
- **Responses:**
  - `500`: the secret is missing or too short
  - `401`: wrong secret
  - `413`: body too large
  - `400`: invalid body
  - `200`: `{ "revalidated": [...] }`
- **Expiry:** each tag is revalidated with `{ expire: 0 }`, so the next page view after a publish shows the change. `updateTag` only works inside Server Actions, and the admin is a separate app.

## Styles: how they map to the template

The source is the **upstream native build** of `8bsite/it-support-website-template` (commit `73ee4790`, MIT, notice in `styles/tokens.css`). Only the template's shared parts are ported here. The section CSS comes later, section by section.

| Template part | Here |
|---|---|
| `layers` (`@layer tokens, base, atoms, layout, sections, scenes`) | Top of `styles/tokens.css`. CSS Modules for sections go in `@layer sections`. |
| `tokens` | `styles/tokens.css`. The template's role names `--color-1`…`--color-8` are kept, so section CSS ports unchanged. They are mapped to the brand roles following `template-selection.md` §6:<br>• `--color-1` page ground = `--color-tint`<br>• `--color-2` ink = `--color-dark`<br>• `--color-3` cards = white<br>• `--color-5` accent on light = `--color-secondary`<br>• `--color-primary` = accent on dark grounds<br>The four brand colours come from the database at runtime. The values in `tokens.css` are only the fallback. |
| `base` | `styles/base.css` `@layer base`: reset, focus ring (`--color-focus`), `.skip`, `.visually-hidden`. |
| `system` | `@layer atoms`: the `m-text`…`m-text-8` type scale, `m-btn` (dark pill), `m-btn-2` (round accent), `m-btn-3` (light pill for dark grounds), `m-link`, `m-icon-btn`, `m-card`/`m-card-2`, `m-field`. |
| `layout` | `@layer layout`: `.wrap` (side gutter), `.rule` (1px hairline), `.plus`. |
| `motion` | `@layer scenes`: the `settle`, `rule` and `cut` primitives, scoped to `[data-8b-live]`. |
| `motion-gate` script | `MOTION_GATE_SCRIPT` in `lib/motion.ts`, injected with `next/script` `beforeInteractive`. It sets `data-8b-live` only when scroll-driven animations are supported **and** reduced motion is off. |
| `motion-kit` script | `components/motion-kit.tsx`: `--i`/`--n` numbering for `[data-8b-items]`, and `.is-in` on `[data-8b-motion]` arrival (IntersectionObserver, default 88% of the viewport, or `data-8b-enter="NN"`). It re-runs on each navigation. |

**Deliberate changes from the template:**
- The template font is replaced by the site font from `lib/fonts.ts`.
- The dot on the dark `m-btn` uses `--color-primary`.
- Focus rings follow `--color-focus`. `.on-dark` and `m-card-2` switch both the focus ring and the accent to `--color-primary`.
- Field borders use `--color-8`, giving 3:1 contrast as WCAG 1.4.11 requires.
- Hover animations also respect `prefers-reduced-motion`.
- The template's smooth mouse-wheel scrolling is **not** ported. The site keeps native scrolling.

**With reduced motion, without scroll-driven animation support, or without JavaScript,** `data-8b-live` is never set and every element shows its finished state.

## Scripts

| Script | What it runs |
|---|---|
| `pnpm dev` | `next dev -p 3101` |
| `pnpm lint` | oxlint with the root `.oxlintrc.json` |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | vitest: theme builder, revalidate handler, motion helpers (happy-dom) |
| `pnpm test:e2e` | Playwright in `e2e/` against `http://localhost:3101` (reuses a running server): home, shell, SEO core, canonical redirects and preview. It needs the local database seeded. |
