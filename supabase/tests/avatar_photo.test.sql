-- #133: foto de perfil. Las políticas del bucket `avatars` y que borrar la cuenta no deje la foto huérfana.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local'),
  ('c0000000-0000-0000-0000-000000000003', 'miren@test.local');
update public.profiles set hidden = true, avatar = 'argazkia' where id = 'c0000000-0000-0000-0000-000000000003';
-- La foto de Miren (perfil oculto) la sube ella antes de esconderse; aquí la pone el dueño de la base.
insert into storage.objects (bucket_id, name, owner_id)
values ('avatars', 'c0000000-0000-0000-0000-000000000003/avatar.jpg', 'c0000000-0000-0000-0000-000000000003');

select is((select public from storage.buckets where id = 'avatars'), false, 'el bucket avatars es privado');

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('avatars', 'a0000000-0000-0000-0000-000000000001/avatar.jpg', 'a0000000-0000-0000-0000-000000000001') $$,
  'sube su foto');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'b0000000-0000-0000-0000-000000000002/avatar.jpg') $$,
  '42501', null, 'no sube en la carpeta de otro');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'a0000000-0000-0000-0000-000000000001/otra.png') $$,
  '42501', null, 'ni otro archivo en la suya');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'ni fuera de su carpeta');
select is(
  (select count(*)::int from storage.objects where name = 'a0000000-0000-0000-0000-000000000001/avatar.jpg'), 1,
  've su foto aunque aún no sea su avatar');

set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select count(*)::int from storage.objects where name = 'a0000000-0000-0000-0000-000000000001/avatar.jpg'), 0,
  'otro no ve una foto que no es el avatar');

set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ update public.profiles set avatar = 'argazkia' where id = auth.uid() $$,
  'elige su foto como avatar');
select is(
  (select count(*)::int from storage.objects where name = 'c0000000-0000-0000-0000-000000000003/avatar.jpg'), 0,
  'no ve la foto de un perfil oculto');
select throws_ok($$ select public.delete_account() $$, 'P0001', 'borra antes la foto de perfil',
  'no borra la cuenta mientras quede la foto');

set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select count(*)::int from storage.objects where name = 'a0000000-0000-0000-0000-000000000001/avatar.jpg'), 1,
  'otro usuario ve la foto de un perfil visible');
-- La API de Storage borra con SQL activando storage.allow_delete_query; la RLS decide qué filas.
set local storage.allow_delete_query = 'true';
update storage.objects set name = 'b0000000-0000-0000-0000-000000000002/avatar.jpg'
  where name = 'a0000000-0000-0000-0000-000000000001/avatar.jpg';
delete from storage.objects where bucket_id = 'avatars';
select lives_ok($$ select public.delete_account() $$, 'sin foto, borra su cuenta');

set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select is(
  (select count(*)::int from storage.objects where name = 'c0000000-0000-0000-0000-000000000003/avatar.jpg'), 1,
  'el dueño de un perfil oculto sí ve su foto');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0, 'sin sesión no se ve ninguna foto');
reset role;
select is(
  (select count(*)::int from storage.objects where name = 'a0000000-0000-0000-0000-000000000001/avatar.jpg'), 1,
  'otro no puede mover ni borrar la foto de Ane');
select is((select count(*)::int from auth.users where id = 'b0000000-0000-0000-0000-000000000002'), 0, 'la cuenta sin foto ya no existe');

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
delete from storage.objects where bucket_id = 'avatars';
select lives_ok($$ select public.delete_account() $$, 'tras borrar su foto, borra su cuenta');
reset role;
select is(
  (select array_agg(name::text) from storage.objects where bucket_id = 'avatars'),
  array['c0000000-0000-0000-0000-000000000003/avatar.jpg'],
  'su foto ya no está y la de otro sigue');

select * from finish();
rollback;
