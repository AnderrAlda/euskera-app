-- P46: el bucket de paquetes es de lectura pública y nadie salvo la clave de servicio escribe en él.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is((select public from storage.buckets where id = 'packs'), true, 'el bucket packs es público');
select is((select allowed_mime_types from storage.buckets where id = 'packs'), array['application/json'],
  'el bucket packs solo admite JSON');

-- Un paquete ya publicado (lo subiría el pipeline con la clave de servicio).
insert into storage.objects (bucket_id, name) values ('packs', 'A1/aaaaaaaaaaaa.json');

set local role anon;
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('packs', 'manifest.json')$$,
  '42501', null, 'anon no sube al bucket packs');
select is_empty($$update storage.objects set name = 'A1/x.json' where bucket_id = 'packs' returning 1$$,
  'anon no cambia paquetes publicados');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('packs', 'manifest.json')$$,
  '42501', null, 'authenticated no sube al bucket packs');
select is_empty($$update storage.objects set name = 'A1/x.json' where bucket_id = 'packs' returning 1$$,
  'authenticated no cambia paquetes publicados');
reset role;

select * from finish();
rollback;
