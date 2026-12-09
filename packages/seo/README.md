# @ephoenix/seo

SEO building blocks shared by the public site (and later the admin's SEO checks). Pure TypeScript source, no I/O. Every builder takes plain inputs, so it is tested without a database or a running app.

| Module | Exports |
|---|---|
| `url.ts` | `getSiteUrl()` (validated `NEXT_PUBLIC_SITE_URL`), `parseSiteUrl()`, `normalizePath()` (lower case, no trailing slash, no query), `absoluteUrl()` (root = bare origin), `absoluteAssetUrl()` |
| `metadata.ts` | `buildMetadata({ settings, path, title?, description?, image?, noindex?, type?, publishedTime?, modifiedTime? })`: Next.js `Metadata` with the title from the settings template (`%s` or `{title}`, plus `{name}`), absolute canonical, Open Graph, Twitter card and robots (noindex for the page, or the whole deployment when `settings.indexable` is false). |
| `breadcrumbs.ts` | `breadcrumbTrail(siteUrl, segments, homeName)`: the single trail used by the visible breadcrumbs and BreadcrumbList. |
| `jsonld.ts` | `organizationNode()` (ProfessionalService with PostalAddress, contactPoint, logo, sameAs), `websiteNode()`, `webPageNode()`, `breadcrumbNode()`, `jsonLdGraph()` and `schemaId` (stable `@id`s: `${siteUrl}#organization`, `${pageUrl}#webpage`, …). Typed with `schema-dts`. |
| `jsonld.ts` | `serializeJsonLd()`: JSON for a script element, with `<`, `>`, `&`, U+2028 and U+2029 escaped. |
| `sitemap.ts` | `renderSitemapIndex()`, `renderUrlSet()` (canonical, de-duplicated, priority clamped), `xmlEscape()` |

**Extending the graph.** New node types (FAQPage in Phase 2; Service, Article, BlogPosting and ItemList in Phase 3) are further functions in `jsonld.ts` that return a `schema-dts` type, take their `@id` from `schemaId`, and reference the organisation, website and page by id. `jsonLdGraph()` combines any of them into one `@graph`.

Scripts: `pnpm lint`, `pnpm typecheck`, `pnpm test`.
