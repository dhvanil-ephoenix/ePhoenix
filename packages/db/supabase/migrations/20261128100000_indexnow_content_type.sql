-- IndexNow ping: pg_net's http_post refuses any Content-Type other than exactly
-- "application/json", and the ping sent "application/json; charset=utf-8". In production, with an
-- IndexNow key set, every publish raised and rolled back. The header is now plain
-- "application/json" (JSON is UTF-8 anyway), and a failing ping only warns: a search-engine ping
-- must never stop a publish.

create or replace function public._indexnow_on_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  key   text;
  env   text;
  site  text;
  path  text;
begin
  if new.action <> 'upsert' then
    return new;
  end if;
  path := public._public_path_of(new.entity_type, new.payload);
  if path is null or (new.payload ? 'published' and (new.payload ->> 'published')::boolean is false)
     or coalesce((new.payload -> 'seo' ->> 'noindex')::boolean, false) then
    return new;
  end if;
  select seo ->> 'indexnow_key' into key from public.site_settings where id = 1;
  select decrypted_secret into env from vault.decrypted_secrets where name = 'site_env';
  select rtrim(decrypted_secret, '/') into site from vault.decrypted_secrets where name = 'site_url';
  if key is null or key !~ '^[a-f0-9]{32}$' or env is distinct from 'production' or site !~ '^https://' then
    return new;
  end if;
  begin
    perform net.http_post(
      url := 'https://api.indexnow.org/indexnow',
      body := jsonb_build_object(
        'host', regexp_replace(site, '^https://([^/]+).*$', '\1'),
        'key', key,
        'keyLocation', site || '/' || key || '.txt',
        'urlList', jsonb_build_array(site || case when path = '/' then '' else path end)),
      headers := jsonb_build_object('content-type', 'application/json'),
      timeout_milliseconds := 10000
    );
  exception when others then
    raise warning 'IndexNow ping for % was not sent: %', path, sqlerrm;
  end;
  return new;
end;
$$;
