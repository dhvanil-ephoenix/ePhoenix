# @ephoenix/site-import

Reads the current live site and writes its content as structured JSON, ready for the content import into the database.

```sh
pnpm --filter @ephoenix/site-import extract --site https://www.example.com   # cached HTML is reused
pnpm --filter @ephoenix/site-import extract --site https://www.example.com --refresh
```

The extractor is read-only: it fetches `sitemap.xml` and every page in it, at most 3 requests at a time, retrying with backoff.

## Output (`data/`)

| File | Contents |
|---|---|
| `pages/<path>.json` | One file per URL. Includes the meta tags (title, description, canonical, OG), the H1, breadcrumbs, FAQs, sections, images, internal and external links, and the raw JSON-LD. FAQs and breadcrumbs come from the JSON-LD. Each section holds its intro text, items (the content under each h3/h4), lists, images, CTAs and counters. |
| `global.json` | The logo, header links, and footer text, links, contacts, socials and badges. |
| `media/` and `media-manifest.json` | Every image from the same site, downloaded once, with its size, dimensions, sha256, alt text and the pages that use it. |
| `supplements.json` | Values the live site renders only on the client, such as counters, recorded here with where they came from. |
| `summary.json` | Counts per URL group, and any failures. |
| `raw/` | The HTML cache. It isn't committed. |

Path to file name: `/` becomes `index.json`, and `/services/aws-engineering` becomes `services__aws-engineering.json`.
