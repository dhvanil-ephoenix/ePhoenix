-- Core: the admin allow-list and the site-wide settings row.
--
-- Access model
--   * site_settings is public content: anyone may read it through the Data
--     API, nobody may write it there. Admin writes arrive later through
--     security definer functions (the publishing engine), never as direct
--     table writes from a browser or a server action.
--   * admins is read only through is_admin() (security definer) and by each
--     user for their own row.

-- ── Helpers ──────────────────────────────────────────────────────────────

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.touch_updated_at() from public, anon, authenticated;

-- ── admins ───────────────────────────────────────────────────────────────

create table public.admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  role        text not null default 'editor' check (role in ('owner', 'editor')),
  created_at  timestamptz not null default now()
);

comment on table public.admins is 'Users allowed into the admin panel, with their role.';

alter table public.admins enable row level security;

create policy "admins read their own row" on public.admins
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.admins from anon;
revoke insert, update, delete, truncate on public.admins from authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ── site_settings ────────────────────────────────────────────────────────

create table public.site_settings (
  id           smallint primary key default 1 check (id = 1),
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  tagline      text,
  description  text,
  -- {"phones": ["+91 …"], "emails": {"sales": "…", "careers": "…"}, "address": "…"}
  contact      jsonb not null default '{"phones": [], "emails": {}, "address": null}'::jsonb
                 check (jsonb_typeof(contact) = 'object'),
  -- [{"platform": "instagram", "url": "https://…"}]
  socials      jsonb not null default '[]'::jsonb check (jsonb_typeof(socials) = 'array'),
  -- {"primary": "#rrggbb", "secondary": "#rrggbb", "dark": "#rrggbb", "tint": "#rrggbb", "font": "Poppins"}
  theme        jsonb not null default '{}'::jsonb check (jsonb_typeof(theme) = 'object'),
  updated_at   timestamptz not null default now()
);

comment on table public.site_settings is 'The one row of site-wide settings (identity, contact, socials, theme).';

create trigger site_settings_touch
  before update on public.site_settings
  for each row execute function public.touch_updated_at();

alter table public.site_settings enable row level security;

create policy "anyone reads site settings" on public.site_settings
  for select to anon, authenticated
  using (true);

-- No insert / update / delete policies, and no grants either, so a later
-- blanket grant can't quietly open a write path.
revoke insert, update, delete, truncate on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant select on public.admins to authenticated;
