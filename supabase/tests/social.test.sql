-- P48: qué ve cada uno del perfil público y de los seguimientos, y quién puede seguir a quién.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local'),
  ('c0000000-0000-0000-0000-000000000003', 'miren@test.local');
update public.profiles set display_name = 'Jon', streak = 4, xp = 120, cefr = 'A1', level_score = 140,
  badges = '{"Lehen urratsa","Txinparta"}', reason = 'familia', invite_code = 'jon000000001'
  where id = 'b0000000-0000-0000-0000-000000000002';
update public.profiles set display_name = 'Miren', invite_code = 'miren0000001' where id = 'c0000000-0000-0000-0000-000000000003';

-- Sin sesión no se ve nada.
set local role anon;
select throws_ok($$ select display_name from public.profiles $$, '42501', null, 'anon no lee perfiles');
select throws_ok($$ select * from public.follows $$, '42501', null, 'anon no lee seguimientos');
select throws_ok($$ select public.profile_by_invite('jon000000001') $$, '42501', null, 'anon no resuelve invitaciones');
reset role;

-- Ane, con sesión.
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select is(
  (select row(display_name, streak, xp, cefr, level_score, badges, reason)::text from public.profiles where id = 'b0000000-0000-0000-0000-000000000002'),
  row('Jon', 4, 120, 'A1', 140, '{"Lehen urratsa","Txinparta"}'::text[], 'familia')::text,
  'lee lo público del perfil de otro');
select is((select count(*)::int from public.profiles where display_name ilike '%mir%'), 1, 'busca por nombre');
select throws_ok($$ select invite_code from public.profiles $$, '42501', null, 'no lee códigos de invitación');
select throws_ok($$ select created_at from public.profiles $$, '42501', null, 'ni la fecha de alta');
select is(length(public.my_invite_code()), 12, 'pide su propio código');
select is(public.profile_by_invite('jon000000001'), 'b0000000-0000-0000-0000-000000000002'::uuid, 'el enlace lleva al perfil de Jon');
select is(public.profile_by_invite('nada'), null, 'un código que no existe no lleva a nadie');
select lives_ok(
  $$ update public.profiles set streak = 2, xp = 30, cefr = 'A2', level_score = 210, badges = '{"Bidean"}', reason = 'trabajo' where id = auth.uid() $$,
  'publica su resumen');
update public.profiles set xp = 999999 where id = 'b0000000-0000-0000-0000-000000000002';
select throws_ok($$ update public.profiles set invite_code = 'mio' where id = auth.uid() $$, '42501', null, 'no elige su código');
select lives_ok(
  $$ insert into public.follows (followee) values ('b0000000-0000-0000-0000-000000000002') $$,
  'sigue a Jon');
select throws_ok(
  $$ insert into public.follows (follower, followee) values ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002') $$,
  '42501', null, 'no hace que otro siga a nadie');
select throws_ok(
  $$ insert into public.follows (followee) values (auth.uid()) $$,
  '23514', null, 'no se sigue a sí misma');
reset role;

-- Miren sigue a Jon; Ane no lo ve. Jon ve a sus dos seguidoras.
insert into public.follows (follower, followee) values
  ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002');
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select is((select count(*)::int from public.follows), 1, 'Ane solo ve su propio seguimiento');
delete from public.follows where follower = 'c0000000-0000-0000-0000-000000000003';
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is((select count(*)::int from public.follows where followee = auth.uid()), 2, 'Jon ve a quien le sigue, y Ane no pudo borrar lo de Miren');
select is((select xp from public.profiles where id = auth.uid()), 120, 'nadie cambió el resumen de Jon');
delete from public.follows where follower = 'a0000000-0000-0000-0000-000000000001';
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select is((select count(*)::int from public.follows), 1, 'Jon no puede deshacer que Ane le siga');
select lives_ok($$ delete from public.follows where followee = 'b0000000-0000-0000-0000-000000000002' $$, 'Ane deja de seguir a Jon');
select is((select count(*)::int from public.follows), 0, 'y ya no le sigue');
reset role;

select * from finish();
rollback;
