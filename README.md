# ePhoenix website

A Turborepo monorepo for the dynamic **ephoenixsolutions.com**. It holds a Next.js public site and a Next.js admin panel, and both use one Supabase database.

| Path | Package | What it is | Dev URL |
|---|---|---|---|
| `apps/admin` | `@ephoenix/admin` | Admin panel, built on next-shadcn-dashboard-starter with Supabase auth | http://localhost:3100 |
| `apps/web` | `@ephoenix/web` | Public site, built on the it-support template design system | http://localhost:3101 |
| `packages/db` | `@ephoenix/db` | Supabase project (migrations, seed, pgTAP tests), generated types, typed clients, queries | — |
| `packages/typescript-config` | `@ephoenix/typescript-config` | Shared `tsconfig` presets | — |
| `docs/analysis` | — | Research reports behind the design decisions | — |

## Requirements

- **Node 22.** See `.nvmrc`.
- **pnpm 12.** It is pinned in `package.json` and comes through corepack: run `corepack enable pnpm` once.
- **Docker.** Supabase runs locally as the `ephoenix` stack on the 547xx ports, separate from other projects' stacks.

## Getting started

```sh
pnpm install
pnpm db:start          # start the local Supabase stack (first run applies migrations + seed)
pnpm db:status         # copy the API URL and anon key into apps/*/.env.local (see .env.example)
pnpm dev               # admin :3100, web :3101
```

**Local admin login:** `admin@local.test` / `admin12345`. This account is created by `packages/db/supabase/seed.sql` and exists only in the local database.

**Local Supabase:**

| Service | URL |
|---|---|
| API | http://127.0.0.1:54721 |
| Postgres | `postgresql://postgres:postgres@127.0.0.1:54722/postgres` |
| Studio | http://127.0.0.1:54723 |
| Auth emails (Inbucket) | http://127.0.0.1:54724 |

## Scripts (run from the repo root)

| Script | What it does |
|---|---|
| `pnpm dev` | Run both apps in dev mode |
| `pnpm lint` / `pnpm typecheck` | oxlint and `tsc --noEmit` across every package |
| `pnpm test` | Unit tests (vitest) |
| `pnpm test:e2e` | Playwright end-to-end tests; needs the stack and dev servers running |
| `pnpm format` / `pnpm format:check` | oxfmt |
| `pnpm db:start` / `db:stop` / `db:status` | Control the local Supabase stack |
| `pnpm db:reset` | Recreate the local DB from migrations + seed |
| `pnpm db:types` | Regenerate `packages/db/src/database.types.ts` |
| `pnpm db:test` | pgTAP database tests (RLS and helpers) |

## How the pieces connect

- **Reads:** the public site reads only published data with the anon key. Row-level security in Postgres enforces what anon can see.
- **Writes:** the admin signs in with Supabase Auth. Every protected request is checked on the server against `public.admins`.
- **Publishing:** when content is published, the admin calls `POST {SITE_URL}/api/revalidate` with `REVALIDATE_SECRET`. The site then refreshes the cache tags for that content. There is no polling.
