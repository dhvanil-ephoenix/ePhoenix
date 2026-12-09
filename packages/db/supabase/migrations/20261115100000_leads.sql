-- Leads from the website's contact forms.
--
-- The site's server action calls submit_lead() with the anon key plus a shared secret (Vault
-- 'lead_submit_secret'), so the RPC cannot be called directly with only the public anon key.
-- Validation and rate limiting (per hashed IP) happen here, in the database.
-- A new lead is announced by POSTing its id to Vault 'lead_notify_url' (the admin's hook, which
-- sends the email), with the header x-lead-secret = Vault 'lead_notify_secret'. Skipped quietly
-- while those secrets are not set, like revalidation.

create table public.leads (
  id               uuid primary key default gen_random_uuid(),
  full_name        text not null check (char_length(btrim(full_name)) between 1 and 120),
  email            text not null check (char_length(email) <= 254),
  phone            text check (char_length(phone) <= 30),
  company          text check (char_length(company) <= 120),
  details          text not null check (char_length(btrim(details)) between 1 and 5000),
  agree_marketing  boolean not null default false,
  source_path      text check (char_length(source_path) <= 200),
  utm              jsonb not null default '{}'::jsonb check (jsonb_typeof(utm) = 'object'),
  ip_hash          text not null check (ip_hash ~ '^[a-f0-9]{64}$'),
  status           text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'closed', 'spam')),
  notes            text check (char_length(notes) <= 5000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index leads_inbox_idx on public.leads (status, created_at desc, id);
create index leads_rate_idx on public.leads (ip_hash, created_at desc);

create trigger leads_touch before update on public.leads
  for each row execute function public.touch_updated_at();

alter table public.leads enable row level security;
revoke all on public.leads from anon;
revoke insert, update, delete, truncate on public.leads from authenticated;
grant select on public.leads to authenticated;
create policy "admins read leads" on public.leads for select to authenticated
  using ((select public.is_admin()));

-- ── Submit (website) ─────────────────────────────────────────────────────

create or replace function public._notify_lead(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target  text;
  secret  text;
begin
  select decrypted_secret into target from vault.decrypted_secrets where name = 'lead_notify_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'lead_notify_secret';
  if target is null or secret is null then
    return;
  end if;
  perform net.http_post(
    url := target,
    body := jsonb_build_object('leadId', p_id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-lead-secret', secret)
  );
end;
$$;

revoke execute on function public._notify_lead(uuid) from public, anon, authenticated;

create or replace function public.submit_lead(p_payload jsonb, p_ip_hash text, p_secret text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  expected  text;
  p         jsonb := coalesce(p_payload, '{}'::jsonb);
  email     text := lower(btrim(p ->> 'email'));
  phone     text := nullif(btrim(p ->> 'phoneNumber'), '');
  src       text := nullif(btrim(p ->> 'sourcePath'), '');
  utm       jsonb := '{}'::jsonb;
  k         text;
  new_id    uuid;
begin
  select decrypted_secret into expected from vault.decrypted_secrets where name = 'lead_submit_secret';
  if expected is null or p_secret is null or p_secret <> expected then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if p_ip_hash is null or p_ip_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid request.' using errcode = 'P0422';
  end if;

  -- At most 3 leads in 10 minutes and 10 a day from one (hashed) address.
  if (select count(*) from public.leads l where l.ip_hash = p_ip_hash and l.created_at > now() - interval '10 minutes') >= 3
     or (select count(*) from public.leads l where l.ip_hash = p_ip_hash and l.created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many requests. Please try again later.' using errcode = 'P0429';
  end if;

  if jsonb_typeof(p) <> 'object' then
    raise exception 'Invalid request.' using errcode = 'P0422';
  end if;
  if char_length(btrim(coalesce(p ->> 'fullName', ''))) not between 1 and 120 then
    raise exception 'fullName: enter your name.' using errcode = 'P0422';
  end if;
  if email is null or char_length(email) > 254
     or email !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' then
    raise exception 'email: enter a valid email address.' using errcode = 'P0422';
  end if;
  if phone is not null and (char_length(phone) > 30 or phone !~ '^\+?[0-9 ()-]{6,30}$') then
    raise exception 'phoneNumber: enter a valid phone number.' using errcode = 'P0422';
  end if;
  if char_length(coalesce(p ->> 'companyName', '')) > 120 then
    raise exception 'companyName: at most 120 characters.' using errcode = 'P0422';
  end if;
  if char_length(btrim(coalesce(p ->> 'projectDetails', ''))) not between 1 and 5000 then
    raise exception 'projectDetails: tell us about your project.' using errcode = 'P0422';
  end if;
  if p ? 'agreeToMarketing' and jsonb_typeof(p -> 'agreeToMarketing') <> 'boolean' then
    raise exception 'agreeToMarketing: must be true or false.' using errcode = 'P0422';
  end if;
  if src is not null and (char_length(src) > 200 or src !~ '^/[a-z0-9\-/]*$') then
    src := null; -- never store an arbitrary referrer
  end if;
  if jsonb_typeof(p -> 'utm') = 'object' then
    foreach k in array array['source', 'medium', 'campaign'] loop
      if jsonb_typeof(p -> 'utm' -> k) = 'string' and char_length(p -> 'utm' ->> k) between 1 and 100 then
        utm := utm || jsonb_build_object(k, p -> 'utm' ->> k);
      end if;
    end loop;
  end if;

  insert into public.leads (full_name, email, phone, company, details, agree_marketing, source_path, utm, ip_hash)
  values (btrim(p ->> 'fullName'), email, phone, nullif(btrim(p ->> 'companyName'), ''),
          btrim(p ->> 'projectDetails'), coalesce((p ->> 'agreeToMarketing')::boolean, false), src, utm, p_ip_hash)
  returning id into new_id;

  perform public._notify_lead(new_id);
  return new_id;
end;
$$;

revoke execute on function public.submit_lead(jsonb, text, text) from public;
grant execute on function public.submit_lead(jsonb, text, text) to anon, authenticated;

-- ── Inbox (admin) ────────────────────────────────────────────────────────

create or replace function public.update_lead(p_id uuid, p_status text, p_notes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can update leads.' using errcode = '42501';
  end if;
  if p_status not in ('new', 'contacted', 'qualified', 'closed', 'spam') then
    raise exception 'Unknown status "%".', p_status using errcode = 'P0422';
  end if;
  if char_length(coalesce(p_notes, '')) > 5000 then
    raise exception 'Notes are at most 5000 characters.' using errcode = 'P0422';
  end if;
  update public.leads set status = p_status, notes = nullif(btrim(p_notes), '') where id = p_id;
  if not found then
    raise exception 'Lead not found.' using errcode = 'P0404';
  end if;
end;
$$;

revoke execute on function public.update_lead(uuid, text, text) from public, anon;
grant execute on function public.update_lead(uuid, text, text) to authenticated;

-- ── Vault: the secrets this migration reads ──────────────────────────────

create or replace function public.upsert_vault_secret(p_name text, p_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
begin
  if p_name not in ('revalidate_url', 'revalidate_secret', 'lead_submit_secret', 'lead_notify_url', 'lead_notify_secret') then
    raise exception 'Unknown secret "%".', p_name using errcode = 'P0422';
  end if;
  select id into sid from vault.secrets where name = p_name;
  if sid is null then
    perform vault.create_secret(p_value, p_name);
  else
    perform vault.update_secret(sid, p_value);
  end if;
end;
$$;

revoke execute on function public.upsert_vault_secret(text, text) from public, anon, authenticated;
grant execute on function public.upsert_vault_secret(text, text) to service_role;
