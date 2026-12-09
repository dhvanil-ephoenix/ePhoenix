# @ephoenix/content

The content model shared by the admin and the public site, consumed as TypeScript source (Zod 4). It is the one place that says what a link, a navigation tree or a page block may contain, so both apps validate the same way.

| Import                       | Exports                                                                                                                                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ephoenix/content`          | `hrefSchema` / `Href`, `navLinkSchema` / `NavLink`, `navItemSchema` / `NavItem`, `navGroupSchema` / `NavGroup`, `headerNavSchema` / `HeaderNav`, `footerSchema` / `Footer`, `globalSchemas`, `GlobalKey`, `isGlobalKey()`, `formatCopyright()` |
| `@ephoenix/content/fields`   | The `FieldDef` engine: `schemaFor()`, `emptyItem()`, `fromRow()`, `toRow()`, `fieldsFor()` and the field types                                                                                                                                 |
| `@ephoenix/content/registry` | `defineBlock()`, `blockRegistry`, `getBlockDefinition()`, `BlockDefinition` (filled with page blocks in Phase 2)                                                                                                                               |

## Links (`Href`)

An internal path (`/`, `/services/ai-consulting`: lower-case letters, digits, `-` and `/`, at most 200 characters, never `//`) or an absolute `https://` URL. Nothing else, so a `javascript:` or `data:` value can never reach an `href`. The database repeats the same rule when a draft is saved.

## Field engine

One `FieldDef[]` drives the admin form (the renderer lives in `apps/admin`), its Zod validation (`schemaFor`) and the mapping between stored JSON and form values (`fromRow` / `toRow`). Types: `text`, `textarea`, `href`, `number`, `select` (optionally `numeric`), `toggle`, `tags`, `color`, `date`, `media`, `richtext`, `ref` (one collection row), `refs` (ordered rows), `list` (repeater, with `minItems`/`maxItems`) and `group` (nested object, optionally `nullable`).

## Blocks

| Type | Stored data |
|---|---|
| `hero` | eyebrow, headline (≤120), highlight (part of the headline), subline, primaryCta / secondaryCta (NavLink or null), image (media id, required), focal {x, y 0–100} or null, messages (≤3 × ≤48), proof [{icon star/check/none, text ≤80}] (≤6) |
| `logo_wall` | heading, clientIds (empty = every published client) |
| `stats` | heading, statIds |
| `highlights` | heading, intro, items [{title ≤80, text ≤240, href}] (≤12) |
| `cards` | eyebrow, heading, intro, variant (problem, capability, persona, value, feature), columns 2/3/4, items [{title, text ≤400, href, image}] (1–12) |
| `process` | heading, intro, steps [{title, text}] (2–8) |
| `text_media` | heading, body (rich text), image, imageSide left/right |
| `quote` | quote ≤400, attribution |
| `testimonials` | heading, intro, testimonialIds (empty = all) |
| `faq` | heading, intro, faqIds (1–20) |
| `team` | heading, intro, memberIds (empty = all) |
| `cta_banner` | heading ≤120, text ≤300, cta (NavLink), secondary (NavLink or null) |
| `rich_text` | body |
| `lead_form` | heading, intro, submitLabel ≤40, successMessage ≤300, showContact |

Optional strings are stored as `null`, never `''`; reference lists keep their order and have no duplicates. A section is `{id: uuid, type, hidden, data}`; a page holds at most 40.

## Rich text

A Lexical `SerializedEditorState` limited to paragraph, heading (h2–h4), quote, bullet and numbered lists (nestable), links (`Href` only) and text with bold, italic or code. No line breaks, inline styles, images or other nodes. `richTextToPlain()` turns it into plain text for meta descriptions and search.

## Collections and pages in the publish queue

Entity key = the row id (uuid). A caller may choose it for a new row; a payload may also carry `id`, which must then equal the key. The payload is the row's columns (without `id`, `updated_at`); `sort` defaults to 0 and `published` to true. Validate with these schemas before calling `save_draft`; the database repeats the key checks.
