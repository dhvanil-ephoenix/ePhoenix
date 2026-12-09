# @ephoenix/db

The database package. It holds the local Supabase stack, migrations, seed and pgTAP tests, plus the generated types, typed Supabase clients and shared queries that both apps import. It is consumed as TypeScript source with no build step; apps list it in `transpilePackages`.

## API

| Import | Exports |
|---|---|
| `@ephoenix/db` | `Database`, `Json`, `Tables`, `TablesInsert`, `TablesUpdate` (generated); row types `SiteSettings`, `Media`, `Redirect`, `PublishQueueItem`, `Revision`; `AdminRole`, `EntityType`, `PreviewDraft`, `SITE_SETTINGS_KEY`; Zod `siteThemeSchema` (`#rrggbb` `primary`, `secondary`, `dark`, `tint`), `siteContactSchema` with `postalAddressSchema` (street, locality, region, postal_code, ISO-2 country, recomputed `formatted`), `siteSocialsSchema`, `siteSeoSchema`, `siteSettingsDraftSchema`, `redirectDraftSchema`; `formatAddress()`, `cacheTagsFor()` |
| `@ephoenix/db/env` | `getPublicSupabaseEnv()`: validated `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`; throws a clear error |
| `@ephoenix/db/public` | `createPublicClient()`: anon, cookie-free client for server-side public reads |
| `@ephoenix/db/server` | `createServerClient(cookieStore)`: `@supabase/ssr` client on Next cookies (`await cookies()`), or a `{ getAll, setAll }` adapter in a proxy |
| `@ephoenix/db/browser` | `createBrowserClient()`: client components |
| `@ephoenix/db/queries` | `getSiteSettings(client)`: the singleton row; throws on an error or a missing row. `getGlobal(client, key)`: `header_nav` / `footer` parsed by `globalSchemas`, or null. `getRedirects(client)`, `getMedia(client, id)`, `mediaUrl(path)` (public Storage URL), `getPreviewDrafts(client, token)` (the one draft a preview token was made for; any entity type). `getPageByPath(client, path)` (parsed; a section that fails its schema is dropped and logged), `listPagePaths(client)` (`{path, updated_at, noindex}`), `getTestimonials(client, ids?)`, `getFaqs(client, ids)`, `getClients(client, ids?)`, `getStats(client, ids)`, `getTeam(client, ids?)` (published rows; the order of `ids` when given, else by sort; an empty optional list means all), `getMediaMany(client, ids)` → `Map`, `inIdOrder()`, `parsePage()` |

## Local stack

Run from the repo root (the scripts forward here):

| Script | Does |
|---|---|
| `pnpm db:start` | Starts the `ephoenix` stack: API `54721`, DB `54722`, Studio `54723`, mail `54724` |
| `pnpm db:reset` | Recreates the database from `supabase/migrations` and runs `supabase/seed.sql` |
| `pnpm db:status` | Prints URLs and keys (copy the anon key into the apps' `.env.local`) |
| `pnpm db:types` | Regenerates `src/database.types.ts` from the local database |
| `pnpm db:test` | Runs the pgTAP tests in `supabase/tests` |
| `pnpm db:stop` | Stops the stack |
| `pnpm --filter @ephoenix/db db:secrets` | Writes the Vault secrets: `revalidate_url`, `revalidate_secret`, `lead_submit_secret`, `site_url`, `site_env` (from `apps/web/.env.local`) and `lead_notify_url`, `lead_notify_secret` (from `apps/admin/.env.local`). Re-run after every `db:reset` |

Storage holds the public `media` bucket (admin-only writes). Realtime, edge functions and analytics are disabled. Sign-up is disabled: owners invite admins, and the invitation email (`supabase/templates/invite.html`) links to the admin's `/auth/confirm`.

**Revalidation target.** pg_net calls the site from inside the database container, where `localhost` is the container itself. `db:secrets` therefore rewrites a localhost site URL to `host.docker.internal`, after checking with `docker exec supabase_db_ephoenix getent hosts host.docker.internal` that the name resolves. On Linux, if it doesn't, the script uses the container network's gateway IP (the Docker host) and says so. `REVALIDATE_TARGET_URL` overrides the target.

## Schema

- **`admins`:** `user_id` (→ `auth.users`, cascade) and `role` (`owner` or `editor`).
  - RLS: a signed-in user reads only their own row.
  - No writes are possible through the Data API.
  - `is_admin()` is `security definer`, with an empty `search_path`.
- **`site_settings`:** the singleton row (`id = 1`) with `name`, `tagline`, `description`, `contact` (`{phones[], emails{sales, careers}, address}`), `socials` (`[{platform, url}]`), `theme` and `updated_at` (set by a trigger).
  - RLS: anyone may read it.
  - No write policies or grants for `anon` or `authenticated`.

- **`media`:** `path` (unique, server-minted `yyyy/mm/<uuid>.<ext>`), `width`, `height`, `mime` (JPEG, PNG, WebP, AVIF, GIF), `bytes` (at most 10 MB) and `alt` (required). Public read. Written only by `register_media`, `update_media_alt` and `delete_media`; the last refuses while `media_usage()` finds a reference.
- **`globals`:** `key` (`header_nav` or `footer`) and `data` (shaped by `globalSchemas` in `@ephoenix/content`). Public read.
- **`redirects`:** `source_path` → `target_path`, status 301 or 308. Public read. `record_redirect(old, new)` is the helper slug-change triggers call: it keeps the map free of chains.
- **`site_settings`** also has `logo_media_id`, `og_image_media_id` (→ `media`) and `seo` (`title_template`, `default_description`, `twitter_handle`). The theme has no `font`; the font is set in the web app's code.

- **`pages`:** `id`, `path` (unique; `/` or lower-case segments), `title`, `seo` (`title`, `description`, `og_image_media_id`, `noindex`), `sections` (typed blocks), `updated_at`. Every row is a live page (new pages are drafts). Changing the path records a 301 from the old one (`record_redirect`); a page published at a redirected path removes that redirect.
- **Collections** (`testimonials`, `faqs`, `clients`, `stats`, `team_members`, `authors`): the columns in `@ephoenix/content`'s schemas, plus `sort` and `published` (authors have no sort). Public read of published rows only; media columns reference `media` (delete is refused while used).

- **Phase 4 settings:** `site_settings.analytics` (`ga4_id` G-…, `gtm_id` GTM-…), `lead_recipient` (null falls back to the sales email), and `seo.google_site_verification`, `seo.llms_intro`, `seo.indexnow_key` (32 hex).
- **IndexNow:** a trigger on `revisions` POSTs the published URL to `api.indexnow.org` (key file at `/<key>.txt`), only when Vault `site_env` is `production`, `site_url` is https and the key is set.
- **SEO reports:** views `seo_link_targets`, `seo_internal_links`, `seo_orphan_pages`, `seo_broken_links` over published content, read through the admin-only `seo_report('orphans' | 'broken')`.

## Publishing

| Function | Who | What |
|---|---|---|
| `save_draft(type, key, payload, action, label)` | admin | One open draft per entity, validated in SQL (links, colours, required keys) |
| `apply_publish(queue_id)` | admin | **The only writer of live rows.** Records a revision, then pg_net POSTs `{"tags": [...]}` to Vault `revalidate_url` with `x-revalidate-secret` |
| `schedule_publish(queue_id, at)` / `unschedule_publish` | admin | One pg_cron job `publish-<id>` per item, which runs `_run_scheduled` once and removes itself |
| `discard_draft(queue_id)` | admin | Throws the draft away |
| `restore_revision(revision_id)` | admin | A new draft from a past version |
| `create_preview_token(queue_id)` | admin | Returns a raw token; only its sha256 is stored, 30-minute TTL |
| `preview_drafts(token)` | anon | Only that token's draft; nothing for an unknown or expired token |
| `list_admins`, `set_admin_role`, `set_admin_role_by_email`, `remove_admin` | owner | Users and roles. The last owner can't be demoted or removed |
| `is_admin()`, `is_owner()` | anyone | Role checks |

Cache tags: `site-settings`, `global:<key>`, `redirects`, `media`, `pages` plus `page:<path>` (`/` → `page:home`, `/a/b` → `page:a:b`; a path change also drops the old path's tag), `testimonials`, `faqs`, `clients`, `stats`, `team`, `authors`.

Entity types: `site_settings` (key `singleton`), `global` (`header_nav`, `footer`), `redirect` (key = source path), and, keyed by the row id (uuid), `page`, `testimonial`, `faq`, `client`, `stat`, `team_member`, `author`. `save_draft` and `apply_publish` are the complete, validated path for importers too: sections are checked by type in SQL (known types, unique ids, required keys, list sizes, media that exists, safe links); run the Zod schemas from `@ephoenix/content` first for the full check.

## Seed (local only)

- **`admin@local.test` / `admin12345`:** an admin with the `owner` role.
- **`nonadmin@local.test` / `nonadmin12345`:** a signed-in user who is not an admin, used by the negative tests.
- **The `site_settings` row:** name, phones, sales and careers emails, the structured address, Instagram and LinkedIn, search defaults and theme `#0d99ff` / `#085c99` / `#1e1d28` / `#f3faff`.
- **Globals:** `header_nav` (Services mega-menu with the 8 categories and 38 services, Industries, the main pages, and the "Let's Work Together" → `/contact` call to action) and `footer`. `src/seed.test.ts` checks both against `globalSchemas`.

## Changing the schema

1. Add a migration: `pnpm --filter @ephoenix/db exec supabase migration new <name>`. Write RLS and grants with it.
2. Add or extend pgTAP tests in `supabase/tests`.
3. Run `pnpm db:reset && pnpm db:types && pnpm db:test`, then `pnpm --filter @ephoenix/db db:secrets`.
4. Export new row types or queries from `src/`.
