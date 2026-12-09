-- pgTAP checks for 20261118100000_custom_sections.sql. Run with `pnpm db:test`.
-- Self-contained; everything is rolled back.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select no_plan();

insert into storage.objects (bucket_id, name) values ('media', '2026/11/cs-photo.png');
insert into public.media (id, path, width, height, mime, bytes, alt)
values ('50000000-0000-4000-8000-0000000000aa', '2026/11/cs-photo.png', 1600, 900, 'image/png', 1000, 'Photo');

-- A valid custom section: two rows, several element types.
create temp table fx (k text primary key, v jsonb) on commit drop;
insert into fx values ('custom', '{
  "id": "50000000-0000-4000-8000-000000000001", "type": "custom", "hidden": false,
  "data": {
    "name": "Promo",
    "style": {"background": "sheet", "photo": null, "spacing": "normal", "width": "normal", "align": "start"},
    "rows": [
      {"id": "50000000-0000-4000-8000-000000000010", "layout": "1-1", "gap": "normal", "valign": "start",
       "phoneOrder": "normal", "columns": [
        {"id": "50000000-0000-4000-8000-000000000011", "elements": [
          {"type": "heading", "id": "50000000-0000-4000-8000-000000000101", "align": null, "hideOn": null,
           "motion": "rise", "text": "Built by you", "tag": "h2", "size": "large", "colour": "blue"},
          {"type": "button", "id": "50000000-0000-4000-8000-000000000102", "align": null, "hideOn": null,
           "motion": null, "label": "Talk to us", "href": "/contact", "variant": "live"}
        ]},
        {"id": "50000000-0000-4000-8000-000000000012", "elements": [
          {"type": "image", "id": "50000000-0000-4000-8000-000000000103", "align": null, "hideOn": "phone",
           "motion": null, "image": "50000000-0000-4000-8000-0000000000aa", "cut": "b", "tint": true,
           "ratio": "4:3", "focal": null, "caption": null, "href": "https://example.com/case"}
        ]}
      ]},
      {"id": "50000000-0000-4000-8000-000000000020", "layout": "1", "gap": "tight", "valign": "center",
       "phoneOrder": "reverse", "columns": [
        {"id": "50000000-0000-4000-8000-000000000021", "elements": [
          {"type": "embed", "id": "50000000-0000-4000-8000-000000000104", "align": null, "hideOn": null,
           "motion": null, "url": "https://calendly.com/example/30min", "title": "Book", "height": "tall"},
          {"type": "cards", "id": "50000000-0000-4000-8000-000000000105", "align": null, "hideOn": null,
           "motion": null, "columns": 3, "titleTag": "h3",
           "items": [{"image": null, "title": "Fast", "text": null, "href": "/services"}]},
          {"type": "divider", "id": "50000000-0000-4000-8000-000000000106", "align": null, "hideOn": null, "motion": null}
        ]}
      ]}
    ]
  }
}');

-- Helpers: the fixture with one value changed at a path, as a one-section list.
create function pg_temp.with(path text[], value jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_set((select v from fx where k = 'custom'), path, value));
$$;
create function pg_temp.check(sections jsonb) returns void language sql as $$
  select public._validate_sections(sections);
$$;

select lives_ok($$select pg_temp.check(jsonb_build_array((select v from fx where k = 'custom')))$$,
  'a valid custom section passes');
select lives_ok($$select pg_temp.check(pg_temp.with('{data,rows}', '[]'))$$,
  'an empty custom section passes');
select lives_ok(
  $$select pg_temp.check(jsonb_build_array((select v from fx where k = 'custom'),
     '{"id": "50000000-0000-4000-8000-000000000002", "type": "quote", "hidden": false,
       "data": {"quote": "Ship it.", "attribution": null}}'::jsonb))$$,
  'a custom section next to an ordinary one passes');

-- The look.
select throws_ok($$select pg_temp.check(pg_temp.with('{data,style,background}', '"neon"'))$$,
  'P0422', null, 'an unknown background is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,style,background}', '"photo"'))$$,
  'P0422', null, 'a photo background needs its photo');
select lives_ok($$select pg_temp.check(jsonb_build_array(jsonb_set(jsonb_set((select v from fx where k = 'custom'),
     '{data,style,background}', '"photo"'), '{data,style,photo}', '"50000000-0000-4000-8000-0000000000aa"')))$$,
  'a photo background with a library photo passes');

-- Rows and columns.
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,0,layout}', '"1-1-1"'))$$,
  'P0422', null, 'a row needs as many columns as its layout');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,0,layout}', '"5"'))$$,
  'P0422', null, 'an unknown row layout is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,1,phoneOrder}', '"sideways"'))$$,
  'P0422', null, 'an unknown phone order is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,1,id}', '"50000000-0000-4000-8000-000000000010"'))$$,
  'P0422', null, 'two parts with the same id are refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,1,columns,0,elements}',
     (select jsonb_agg(jsonb_build_object('type', 'divider', 'id', gen_random_uuid()))
        from generate_series(1, 21))))$$,
  'P0422', null, 'a column of 21 elements is refused');

-- Elements.
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,0,columns,0,elements,0,type}', '"script"'))$$,
  'P0422', null, 'an unknown element is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,0,columns,0,elements,0,tag}', '"div"'))$$,
  'P0422', null, 'a heading tag outside h1–h6 and p is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,0,columns,0,elements,0,colour}', '"#ff0000"'))$$,
  'P0422', null, 'a colour outside the theme is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,0,columns,0,elements,1,href}', '"javascript:alert(1)"'))$$,
  'P0422', null, 'a javascript: link is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,0,columns,0,elements,1,href}', '"//evil.example"'))$$,
  'P0422', null, 'a protocol-relative link is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,0,columns,1,elements,0,image}', '"50000000-0000-4000-8000-0000000000ff"'))$$,
  'P0422', null, 'an image outside the media library is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,1,columns,0,elements,0,url}', '"https://evil.example/frame"'))$$,
  'P0422', null, 'an embed from another host is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,1,columns,0,elements,0,url}', '"https://youtube.com.evil.example/watch?v=x"'))$$,
  'P0422', null, 'a look-alike embed host is refused');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,1,columns,0,elements,0,url}', '"https://user@calendly.com/x"'))$$,
  'P0422', null, 'an embed link with user info is refused');
select lives_ok($$select pg_temp.check(pg_temp.with('{data,rows,1,columns,0,elements,0,url}', '"https://www.youtube.com/watch?v=dQw4w9WgXcQ"'))$$,
  'a YouTube link is a valid embed');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,1,columns,0,elements,1,titleTag}', '"h1"'))$$,
  'P0422', null, 'a card title is never an h1');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,1,columns,0,elements,1,items}', '[]'))$$,
  'P0422', null, 'cards need at least one card');
select throws_ok($$select pg_temp.check(pg_temp.with('{data,rows,0,columns,0,elements,0,text}', '""'))$$,
  'P0422', null, 'an empty heading is refused');

-- The ordinary checks still run.
select throws_ok(
  $$select pg_temp.check(jsonb_build_array((select v from fx where k = 'custom'),
     '{"id": "50000000-0000-4000-8000-000000000003", "type": "process", "hidden": false,
       "data": {"heading": "Steps", "headingTag": "div", "intro": null, "steps": []}}'::jsonb))$$,
  'P0422', null, 'an ordinary section next to a custom one is still checked');

select ok(not has_function_privilege('authenticated', 'public._validate_custom_section(jsonb, int)', 'execute'),
  'signed-in users cannot call the custom section check directly');

select * from finish();
rollback;
