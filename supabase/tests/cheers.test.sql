-- P50: quién puede felicitar a quién, por qué y quién lo ve.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local'),
  ('c0000000-0000-0000-0000-000000000003', 'miren@test.local');
update public.profiles set display_name = 'Jon', streak = 8, badges = '{"Txinparta"}'
  where id = 'b0000000-0000-0000-0000-000000000002';
-- Ane sigue a Jon; Miren no sigue a nadie.
insert into public.follows (follower, followee) values
  ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002');

set local role anon;
select throws_ok($$ select * from public.cheers $$, '42501', null, 'anon no lee felicitaciones');
select throws_ok(
  $$ insert into public.cheers (recipient, gesture, occasion) values ('b0000000-0000-0000-0000-000000000002', 'aupa', 'racha:7') $$,
  '42501', null, 'ni felicita');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.cheers (recipient, gesture, occasion) values ('b0000000-0000-0000-0000-000000000002', 'zorionak', 'racha:7') $$,
  'Ane felicita a Jon por su racha de 7 días');
select lives_ok(
  $$ insert into public.cheers (recipient, gesture, occasion) values ('b0000000-0000-0000-0000-000000000002', 'aupa', 'insignia:Txinparta') $$,
  'y por su insignia');
select throws_ok(
  $$ insert into public.cheers (recipient, gesture, occasion) values ('b0000000-0000-0000-0000-000000000002', 'aupa', 'racha:7') $$,
  '23505', null, 'una sola vez por logro');
select throws_ok(
  $$ insert into public.cheers (recipient, gesture, occasion) values ('b0000000-0000-0000-0000-000000000002', 'aupa', 'racha:14') $$,
  '42501', null, 'no por una racha que no tiene');
select throws_ok(
  $$ insert into public.cheers (recipient, gesture, occasion) values ('b0000000-0000-0000-0000-000000000002', 'aupa', 'racha:5') $$,
  '42501', null, 'ni por una racha fuera de las marcadas');
select throws_ok(
  $$ insert into public.cheers (recipient, gesture, occasion) values ('b0000000-0000-0000-0000-000000000002', 'aupa', 'insignia:Bidean') $$,
  '42501', null, 'ni por una insignia que no tiene');
select throws_ok(
  $$ insert into public.cheers (recipient, gesture, occasion) values ('b0000000-0000-0000-0000-000000000002', 'hola', 'insignia:Txinparta') $$,
  '23514', null, 'solo con los gestos de la app');
select throws_ok(
  $$ insert into public.cheers (sender, recipient, gesture, occasion) values ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 'aupa', 'racha:3') $$,
  '42501', null, 'no felicita en nombre de otra');
select throws_ok(
  $$ update public.cheers set gesture = 'aupa' $$,
  '42501', null, 'no cambia una felicitación');
select is((select count(*)::int from public.cheers where sender = auth.uid()), 2, 'Ane ve las que ha mandado');
delete from public.cheers;
select is((select count(*)::int from public.cheers), 2, 'y no puede borrar las que ha mandado');

-- Miren no sigue a Jon: ni felicita ni ve las de Ane.
set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.cheers (recipient, gesture, occasion) values ('b0000000-0000-0000-0000-000000000002', 'aupa', 'racha:3') $$,
  '42501', null, 'solo felicita a quien sigue');
select is((select count(*)::int from public.cheers), 0, 'Miren no ve felicitaciones ajenas');

-- Jon ve las que recibe.
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is(
  (select array_agg(gesture || ' ' || occasion order by gesture) from public.cheers where recipient = auth.uid()),
  '{"aupa insignia:Txinparta","zorionak racha:7"}'::text[],
  'Jon recibe las dos felicitaciones de Ane');
select lives_ok($$ delete from public.cheers where occasion = 'racha:7' $$, 'Jon quita una');
select is((select count(*)::int from public.cheers), 1, 'y queda la otra');
reset role;

select * from finish();
rollback;
