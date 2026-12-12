-- P52: quién reta a quién, quién acepta, quién responde, quién lo ve y que el servidor corrige.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local'),
  ('c0000000-0000-0000-0000-000000000003', 'miren@test.local');
-- Ane sigue a Jon; Miren no sigue a nadie.
insert into public.follows (follower, followee) values
  ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002');


set local role anon;
select throws_ok($$ select * from public.duels $$, '42501', null, 'anon no lee duelos');
select throws_ok($$ select * from public.duel_answers $$, '42501', null, 'ni respuestas');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.duels (id, opponent, questions) values ('d0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', '[{"prompt":"etxea","options":["casa","perro"],"answer":0},{"prompt":"txakurra","options":["casa","perro"],"answer":1}]') $$,
  'Ane reta a Jon, a quien sigue');
select throws_ok(
  $$ insert into public.duels (opponent, questions) values ('b0000000-0000-0000-0000-000000000002', '[{"prompt":"etxea","options":["casa","perro"],"answer":0},{"prompt":"txakurra","options":["casa","perro"],"answer":1}]') $$,
  '23505', null, 'un reto pendiente por pareja');
select throws_ok(
  $$ insert into public.duels (opponent, questions) values ('c0000000-0000-0000-0000-000000000003', '[{"prompt":"etxea","options":["casa","perro"],"answer":0},{"prompt":"txakurra","options":["casa","perro"],"answer":1}]') $$,
  '42501', null, 'no reta a quien no sigue');
select throws_ok(
  $$ insert into public.duels (opponent, questions) values ('b0000000-0000-0000-0000-000000000002', '[{"prompt":"x","options":["a","b"],"answer":2}]') $$,
  '23514', null, 'la clave tiene que estar entre las opciones');
select throws_ok(
  $$ insert into public.duels (opponent, questions) values ('b0000000-0000-0000-0000-000000000002', '[{"prompt":"x","options":["a","b"],"answer":0}, 5]') $$,
  '23514', null, 'y cada pregunta tiene que ser una pregunta');
select throws_ok(
  $$ insert into public.duels (opponent, questions) values ('b0000000-0000-0000-0000-000000000002', '[{"prompt":"x","options":[1,{}],"answer":0}]') $$,
  '23514', null, 'las opciones son textos');
select throws_ok(
  $$ insert into public.duels (opponent, questions) values ('b0000000-0000-0000-0000-000000000002', jsonb_build_array(jsonb_build_object('prompt', repeat('x', 201), 'options', '["a","b"]'::jsonb, 'answer', 0))) $$,
  '23514', null, 'y cortos');
select throws_ok(
  $$ insert into public.duels (challenger, opponent, questions) values ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '[{"prompt":"etxea","options":["casa","perro"],"answer":0},{"prompt":"txakurra","options":["casa","perro"],"answer":1}]') $$,
  '42501', null, 'no reta en nombre de otro');
select throws_ok(
  $$ insert into public.duel_answers (duel, q, choice, ms) values ('d0000000-0000-0000-0000-000000000001', 0, 0, 900) $$,
  '42501', null, 'no se responde antes de que Jon acepte');
update public.duels set status = 'active' where id = 'd0000000-0000-0000-0000-000000000001';
select is((select status from public.duels), 'pending', 'Ane no puede aceptar su propio reto');

set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select is((select count(*)::int from public.duels), 0, 'Miren no ve el duelo');
update public.duels set status = 'active';
select throws_ok(
  $$ insert into public.duel_answers (duel, q, choice, ms) values ('d0000000-0000-0000-0000-000000000001', 0, 0, 900) $$,
  '42501', null, 'ni responde en él');

set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is((select status from public.duels), 'pending', 'Miren no ha podido aceptarlo');
select throws_ok(
  $$ update public.duels set questions = '[]' $$,
  '42501', null, 'Jon no cambia las preguntas');
select lives_ok($$ update public.duels set status = 'active' $$, 'Jon acepta');
select isnt((select started_at from public.duels), null, 'y el duelo empieza');
update public.duels set status = 'declined';
select is((select status from public.duels), 'active', 'aceptado, no se rechaza');
select lives_ok(
  $$ insert into public.duel_answers (duel, q, choice, ms) values ('d0000000-0000-0000-0000-000000000001', 0, 0, 1200) $$,
  'Jon responde');
select throws_ok(
  $$ insert into public.duel_answers (duel, q, choice, correct, ms) values ('d0000000-0000-0000-0000-000000000001', 1, 0, true, 1200) $$,
  '42501', null, 'sin decidir él si acierta');
select lives_ok(
  $$ insert into public.duel_answers (duel, q, choice, ms) values ('d0000000-0000-0000-0000-000000000001', 1, 0, 1500) $$,
  'responde la segunda');
select is(
  (select array_agg(correct order by q) from public.duel_answers), '{t,f}'::boolean[], 'el servidor corrige: acierta la primera y falla la segunda');
select throws_ok(
  $$ insert into public.duel_answers (duel, q, choice, ms) values ('d0000000-0000-0000-0000-000000000001', 1, 1, 800) $$,
  '23505', null, 'una vez por pregunta');
select throws_ok(
  $$ insert into public.duel_answers (duel, q, choice, ms) values ('d0000000-0000-0000-0000-000000000001', 2, 0, 800) $$,
  '22023', null, 'solo a preguntas que existen');

set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.duel_answers (duel, q, choice, ms) values ('d0000000-0000-0000-0000-000000000001', 0, 0, 700) $$,
  'Ane responde');
select is((select count(*)::int from public.duel_answers), 3, 'y ve las respuestas de los dos');

-- Con el duelo ya en marcha, Miren sigue fuera: ni lo ve, ni ve sus respuestas, ni responde, ni toca nada.
set local request.jwt.claims = '{"sub": "c0000000-0000-0000-0000-000000000003", "role": "authenticated"}';
select is((select count(*)::int from public.duels) + (select count(*)::int from public.duel_answers), 0, 'Miren no ve el duelo activo ni sus respuestas');
select throws_ok(
  $$ insert into public.duel_answers (duel, q, choice, ms) values ('d0000000-0000-0000-0000-000000000001', 1, 1, 900) $$,
  '42501', null, 'ni responde en él ya activo');
reset role;

select * from finish();
rollback;
