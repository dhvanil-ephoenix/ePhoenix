-- A redirect may not close a loop. /a → /b was accepted while /b → /a was live, and visitors then
-- bounced between the two for ever (found by the MCP live test). The check follows the live
-- redirects from the new target; if the chain comes back to the source, the save is refused.
-- In the database, so neither the admin, an agent nor a direct API call can create one.

alter function public._validate_payload(text, text, text, jsonb) rename to _validate_payload_v6;

create or replace function public._validate_payload(p_type text, p_key text, p_action text, p_payload jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  hop   text;
  path  text[];
begin
  perform public._validate_payload_v6(p_type, p_key, p_action, p_payload);
  if p_type <> 'redirect' or p_action <> 'upsert' then
    return;
  end if;
  hop := p_payload ->> 'target_path';
  path := array[p_key, hop];
  for i in 1 .. 20 loop
    if hop = p_key then
      raise exception 'This redirect would make a loop: %.', array_to_string(path, ' → ')
        using errcode = 'P0422';
    end if;
    select d.target_path into hop from public.redirects d where d.source_path = hop;
    exit when not found;
    path := path || hop;
  end loop;
end;
$$;

revoke execute on function public._validate_payload_v6(text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public._validate_payload(text, text, text, jsonb) from public, anon, authenticated;
