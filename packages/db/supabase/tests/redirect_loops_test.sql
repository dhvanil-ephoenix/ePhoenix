-- pgTAP checks for 20261126100000_redirect_loops.sql. Run with `pnpm db:test`.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;
select no_plan();

insert into public.redirects (source_path, target_path, status) values
  ('/zz-loop-b', '/zz-loop-c', 301), ('/zz-loop-c', '/zz-loop-a', 301);

select throws_like($$select public._validate_payload('redirect', '/zz-loop-a', 'upsert', '{"target_path": "/zz-loop-b", "status": 301}')$$,
  '%loop: /zz-loop-a → /zz-loop-b → /zz-loop-c → /zz-loop-a%', 'a redirect that closes a loop through others is refused');
select throws_ok($$select public._validate_payload('redirect', '/zz-self', 'upsert', '{"target_path": "/zz-self", "status": 301}')$$,
  'P0422', null, 'a redirect to itself is refused');
select lives_ok($$select public._validate_payload('redirect', '/zz-loop-x', 'upsert', '{"target_path": "/zz-loop-b", "status": 301}')$$,
  'a redirect into a chain that does not come back is accepted');
select lives_ok($$select public._validate_payload('redirect', '/zz-loop-a', 'delete', '{}')$$,
  'deleting a redirect is never refused');

select * from finish();
rollback;
