-- P51: quién invita a una racha compartida, quién acepta, quién la termina y quién ve los días de práctica.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local'),
  ('c0000000-0000-0000-0000-000000000003', 'miren@test.local');
-- Ane sigue a Jon y a Miren; Miren no sigue a nadie.
insert into public.follows (follower, followee) values
  ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002'),
  ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003');
-- Hoy practican Ane y Jon (una lección y una práctica); Jon también contesta y gasta, que no cuenta;
-- y hace un mes, antes de la pareja, practicaron los dos.
insert into public.progress_events (user_id, id, day, at, type, body) values
  ('a0000000-0000-0000-0000-000000000001', 'l1', current_date, now(), 'lesson_done', '{"lesson": "u/l1", "xp": 10, "perfect": false, "combo": 0}'),
  ('a0000000-0000-0000-0000-000000000001', 'l2', current_date, now(), 'lesson_done', '{"lesson": "u/l2", "xp": 10, "perfect": false, "combo": 0}'),
  ('b0000000-0000-0000-0000-000000000002', 'p1', current_date, now(), 'practice_done', '{}'),
  ('b0000000-0000-0000-0000-000000000002', 'a1', current_date + 1, now(), 'answer', '{"verdict": "correct", "words": [], "tags": []}'),
  ('a0000000-0000-0000-0000-000000000001', 'l0', current_date - 30, now() - interval '30 days', 'lesson_done', '{"lesson": "u/l0", "xp": 10, "perfect": false, "combo": 0}'),
  ('b0000000-0000-0000-0000-000000000002', 'l0', current_date - 30, now() - interval '30 days', 'lesson_done', '{"lesson": "u/l0", "xp": 10, "perfect": false, "combo": 0}'),
  ('c0000000-0000-0000-0000-000000000003', 'l1', current_date, now(), 'lesson_done', '{"lesson": "u/l1", "xp": 10, "perfect": false, "combo": 0}');

set local role anon;
select throws_ok($$ select * from public.streak_pairs $$, '42501', null, 'anon no lee parejas');
select throws_ok($$ select * from public.pair_days('e0000000-0000-0000-0000-000000000001') $$, '42501', null, 'ni días');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.streak_pairs (id, partner) values ('e0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002') $$,
  'Ane invita a Jon, a quien sigue');
select throws_ok(
  $$ insert into public.streak_pairs (partner) values ('b0000000-0000-0000-0000-000000000002') $$,
  '23505', null, 'una pareja por dúo');
select throws_ok(
  $$ insert into public.streak_pairs (partner) values ('a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'no se invita a sí misma (no se sigue)');
select throws_ok(
  $$ insert into public.streak_pairs (inviter, partner) values ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002') $$,
  '42501', null, 'no invita en nombre de otra');
select is((select count(*)::int from public.pair_days('e0000000-0000-0000-0000-000000000001')), 0, 'sin aceptar no se ven los días');
update public.streak_pairs set status = 'active' where id = 'e0000000-0000-0000-0000-000000000001';
select is((select status from public.streak_pairs where id = 'e0000000-0000-0000-0000-000000000001'), 'pending', 'quien invita no acepta por el otro');

set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select is((select count(*)::int from public.streak_pairs), 0, 'Miren no ve la pareja de otros');
select throws_ok(
  $$ insert into public.streak_pairs (partner) values ('a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'Miren no invita a quien no sigue');
delete from public.streak_pairs;

set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is((select count(*)::int from public.streak_pairs), 1, 'Jon ve la invitación');
select throws_ok(
  $$ update public.streak_pairs set partner = 'c0000000-0000-0000-0000-000000000003' $$,
  '42501', null, 'el invitado solo cambia el estado');
select lives_ok($$ update public.streak_pairs set status = 'active' $$, 'Jon acepta');
select isnt((select started_at from public.streak_pairs), null, 'aceptar fija el inicio');
update public.streak_pairs set status = 'pending';
select is((select status from public.streak_pairs), 'active', 'no hay vuelta atrás');
select results_eq(
  $$ select user_id::text, day from public.pair_days('e0000000-0000-0000-0000-000000000001') $$,
  $$ values ('a0000000-0000-0000-0000-000000000001', current_date), ('b0000000-0000-0000-0000-000000000002', current_date) $$,
  'los dos ven los días con lección o práctica desde que empezó, uno por día');

set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select is((select count(*)::int from public.pair_days('e0000000-0000-0000-0000-000000000001')), 0, 'Miren no ve los días de otra pareja');
delete from public.streak_pairs;

set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select is((select count(*)::int from public.streak_pairs), 1, 'Miren no puede borrarla: sigue viva para Ane');
reset role;
select throws_ok(
  $$ update public.streak_pairs set inviter = 'c0000000-0000-0000-0000-000000000003', status = 'active' $$,
  '42501', null, 'ni con todos los permisos cambia otra cosa que el estado');

set local role authenticated;
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
delete from public.streak_pairs where id = 'e0000000-0000-0000-0000-000000000001';
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select is((select count(*)::int from public.pair_days('e0000000-0000-0000-0000-000000000001')), 0, 'Jon, el invitado, la termina y ya no se ven los días');

select * from finish();
rollback;
