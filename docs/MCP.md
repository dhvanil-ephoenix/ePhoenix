# The website MCP server

AI agents (claude.ai and the Claude apps, Claude Code, ChatGPT, Cursor and other MCP clients) can
edit the website through the admin's MCP endpoint, with the same rules as the admin panel. Every
change is versioned and can be reverted, one item or a whole task at a time.

- **Endpoint:** `https://<admin domain>/api/mcp` (Streamable HTTP; locally `http://localhost:3100/api/mcp`).
- **Sign-in:** OAuth 2.1. The AI app opens a browser window, you sign in to the admin, and choose
  what the agent may do. The agent then acts as you; its changes show as "you via Claude".
- **Where it lives:** `apps/admin/src/app/api/mcp/route.ts`, `apps/admin/src/features/mcp/`.

## Connecting an AI app

The admin's **AI agents** page shows the exact URL to paste, with a copy button.

| App | How |
| --- | --- |
| claude.ai and the Claude apps | Settings → Connectors → Add custom connector. Name it, paste the URL, then Connect. A browser window opens for the sign-in. Connectors added on claude.ai also work in the desktop and mobile apps. |
| Claude Code | `claude mcp add --transport http website https://<admin domain>/api/mcp`, then run `/mcp` in Claude Code and choose the server to sign in. |
| ChatGPT | Settings → Apps & Connectors → Advanced settings → turn on Developer mode. Then Create, paste the URL as the MCP server URL and choose OAuth as the authentication. |
| Cursor | Settings → MCP → Add, or add `{ "mcpServers": { "website": { "url": "https://<admin domain>/api/mcp" } } }` to `~/.cursor/mcp.json`. Cursor shows a Login button for the server. |

The menus of these apps change from time to time; the URL and "OAuth" are what matter.

## What an agent may do

Each agent gets its own permissions, chosen on the consent screen and changeable later under
**AI agents** in the admin:

| Permission | Lets the agent |
| --- | --- |
| Drafts (always on) | Read all content and save drafts. Nothing goes live. |
| Publish | Put drafts live, now or on a schedule. |
| Delete | Delete pages, items and images (every delete can be restored). |
| Leads | Read and update the leads inbox (personal data from visitors). |
| Settings | Change the theme, header, footer, site settings and redirects. |

Agents can never manage admin users. **Revoke** on the AI agents page blocks an agent on its very
next call. Every call is logged and shown there.

These rules are enforced in the database (`_require_capability` in
`packages/db/supabase/migrations/20261120100000_agents.sql`), not only in the MCP code: an
agent's token cannot do more than its grant even if used directly against Supabase.

## Versions and reverting

Every change to content, images and redirects is kept as a numbered version, forever:

- **Each draft save, publish, schedule, discard and delete** is a version. A delete keeps a copy of
  what was deleted.
- **Restore any version** from an item's History panel in the admin, or with `restore_version`. A
  restore comes back as a draft by default, or can go live at once.
- **Compare any two versions** side by side (History panel → Compare, or `diff_versions`).
- **Changesets** group one task's changes. Agents open one with `begin_changeset` and pass its id
  to every change. **Changes** in the admin lists them; one revert undoes the whole task (as
  drafts or live). A revert is itself a changeset, so it can be undone too. A revert is refused,
  changing nothing, when someone else edited one of its items afterwards.
- **Recently deleted** (on the Changes page, or `list_deleted`) brings deleted items and images
  back.

Agents cannot overwrite an open draft someone else wrote, and pass `expected_version` so they
never overwrite a newer change.

## The tools

| Area | Tools |
| --- | --- |
| Session | `whoami` |
| Content | `list_kinds`, `describe_kind`, `describe_block`, `list_items`, `get_item`, `create_item`, `save_draft`, `add_section`, `update_section`, `move_section`, `remove_section`, `preview_link`, `publish`, `schedule`, `unschedule`, `discard_draft`, `delete_item` |
| Guide | `get_guide`, `check_page` |
| History | `begin_changeset`, `close_changeset`, `list_changesets`, `get_changeset`, `revert_changeset`, `list_versions`, `get_version`, `diff_versions`, `restore_version`, `list_deleted` |
| Media | `list_media`, `get_media`, `upload_media_from_url`, `update_media_alt`, `delete_media`, `restore_media`, `media_usage` |
| Site | `list_redirects`, `save_redirect`, `delete_redirect`, `seo_report`, `list_leads`, `get_lead`, `update_lead` |

Text written by website visitors (leads) is returned wrapped as untrusted data, so a message
cannot pass itself off as instructions to the agent.

## The rule book

Agents get a guide to building pages, so a page they build is made of the right blocks, has a
rhythm and keeps both sides of each section in balance. It lives in `packages/content/src/guide`:

- `blocks.ts` (`BLOCK_GUIDE`): per block, what it is for and not for, when each layout fits,
  its content budget (item counts, words) and what keeps its sides balanced.
- `page.ts`: `CONTENT_PATTERNS` (content → block and layout) and `PAGE_RULES` (rhythm,
  choosing a block, balance, headings, writing, rebuilding a page from a reference).
- `check.ts` (`checkPage`): measures a page against the guide; each finding is "fix" or
  "consider".

`get_guide` serves it by topic, `describe_block` carries each block's part, and `check_page`
runs `checkPage` on an item's draft. The server instructions tell agents to read the guide
before building and to fix what `check_page` lists before showing a preview.

The guide never names another company, site or brand: it describes content patterns. Its
test fails on any web address or domain in it, and keeps a list of names that must never
appear. When a page is modelled on another site, the agent passes its address to `check_page`
as `source_url`, and the site's name (read from the address, never stored) is flagged wherever
it shows up in the page.

To change a rule, edit those files: the guide, the check and the MCP all follow.

## Setting up a hosted environment

1. **Apply the migrations** to the hosted Supabase project (`supabase db push` from `packages/db`
   with the project linked), then regenerate the types if anything changed.
2. **Supabase dashboard → Authentication → OAuth Server:** turn it on, set the authorization path
   to `/oauth/consent`, and allow dynamic client registration (AI apps register themselves; an
   admin still approves each one).
3. **Authentication → URL Configuration:** the Site URL is the admin's URL
   (`https://<admin domain>`), because the consent screen is `Site URL + /oauth/consent`.
4. **Project Settings → JWT Keys:** move to asymmetric signing keys (ES256) and rotate the new key
   in, so tokens are verified against the public keys.
5. **Authentication → Email:** turn on **"Require current password when changing password"** and
   "Secure password change". An agent's OAuth token has the same Auth powers as a normal session,
   and "Secure password change" alone only asks for a nonce after 24 hours, so without the first
   setting a token could change your password. With it, a password change needs the current
   password, which an agent never has (`e2e/mcp.spec.ts` checks this). The admin's Account page
   asks for the current password; invited admins setting their first password do not need it.
6. **Vercel (admin and web):** use the new-style keys, which do not change when signing keys
   rotate: `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the publishable key (`sb_publishable_…`),
   `SUPABASE_SERVICE_ROLE_KEY` (admin only) = the secret key (`sb_secret_…`). Also set
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SITE_URL`.
7. Check `https://<admin domain>/.well-known/oauth-protected-resource` names `/api/mcp` as the
   resource and Supabase Auth (`https://<project>.supabase.co/auth/v1`) as the authorization server.

## Local development

- `packages/db/supabase/config.toml` turns on the OAuth server, ES256 signing keys and secure
  password change. The signing key file is per machine and not committed; create it once in
  `packages/db` with `echo [] > supabase/signing_keys.json` and then
  `pnpm exec supabase gen signing-key --algorithm ES256`, and restart Supabase.
- The apps' `.env.local` use the publishable and secret keys from `pnpm exec supabase status`.
- To try a real client against a local admin, expose it over https (for example a Cloudflare
  tunnel) and set `jwt_issuer` in `config.toml` to the tunnel's `/auth/v1` URL. The MCP Inspector
  (`npx @modelcontextprotocol/inspector`) also works against `http://localhost:3100/api/mcp`.
- Tests: `pnpm exec supabase test db` (`agents_test`, `versioning_test`, `history_feed_test`),
  `pnpm exec vitest run src/features/mcp` in `apps/admin`, and the Playwright specs
  `e2e/mcp.spec.ts` and `e2e/history.spec.ts`.

## Troubleshooting

- **The app says sign-in failed:** check the OAuth Server settings and the Site URL (steps 2–3).
- **401 after it worked before:** the agent was revoked or its user is no longer an admin; connect
  again and approve it (or use "Approve again" on the AI agents page).
- **"open draft by …":** someone else is editing that item; they publish or discard it first.
- **"changed since you read it":** read the item again (`get_item`) and retry with the new version.
