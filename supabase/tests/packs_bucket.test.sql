-- P46: el bucket de paquetes es de lectura pública y nadie salvo la clave de servicio escribe en él.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select is((select public from storage.buckets where id = 'packs'), true, 'el bucket packs es público');
select is((select allowed_mime_types from storage.buckets where id = 'packs'), array['application/json'],
  'el bucket packs solo admite JSON');

-- Un paquete ya publicado (lo subiría el pipeline con la clave de servicio).
insert into storage.objects (bucket_id, name) values ('packs', 'A1/aaaaaaaaaaaa.json');

set local role anon;
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('packs', 'manifest.json')$$,
  '42501', null, 'anon no sube al bucket packs');
select lives_ok($$update storage.objects set name = 'A1/x.json' where bucket_id = 'packs'$$, 'anon intenta renombrar');
reset role;
select is((select name from storage.objects where bucket_id = 'packs'), 'A1/aaaaaaaaaaaa.json',
  'anon no cambia paquetes publicados');

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('packs', 'manifest.json')$$,
  '42501', null, 'authenticated no sube al bucket packs');
select lives_ok($$update storage.objects set name = 'A1/x.json' where bucket_id = 'packs'$$,
  'authenticated intenta renombrar');
reset role;
select is((select name from storage.objects where bucket_id = 'packs'), 'A1/aaaaaaaaaaaa.json',
  'authenticated no cambia paquetes publicados');

select * from finish();
rollback;
