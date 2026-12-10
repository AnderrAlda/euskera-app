-- P49: las ligas solo las toca service_role; grupos con tope; eventos para la XP semanal; un reparto por grupo;
-- y la consulta de un grupo de 30 usuarios con un año de eventos en menos de 200 ms (ADR 0002).
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local'),
  ('c0000000-0000-0000-0000-000000000003', 'miren@test.local');

-- Un usuario con sesión no ve ni toca nada de las ligas.
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select throws_ok($$ select * from public.league_members $$, '42501', null, 'no lee los miembros');
select throws_ok($$ select * from public.league_groups $$, '42501', null, 'no lee los grupos');
select throws_ok($$ select public.league_join(auth.uid(), '2026-12-07', 6::smallint, 30) $$, '42501', null, 'no se apunta él mismo');
select throws_ok($$ select public.league_events(array[auth.uid()], '2026-12-13') $$, '42501', null, 'no lee eventos de otros');
select throws_ok($$ select public.league_settle(1, '[]') $$, '42501', null, 'no reparte');
reset role;

set local role service_role;
-- Grupos de 2 para la prueba: Ane y Jon juntos, Miren en otro; apuntarse dos veces no cambia nada.
select is(public.league_join('a0000000-0000-0000-0000-000000000001', '2026-12-07', 1::smallint, 2),
  public.league_join('b0000000-0000-0000-0000-000000000002', '2026-12-07', 1::smallint, 2), 'los dos primeros comparten grupo');
select isnt(public.league_join('c0000000-0000-0000-0000-000000000003', '2026-12-07', 1::smallint, 2),
  public.league_join('a0000000-0000-0000-0000-000000000001', '2026-12-07', 1::smallint, 2), 'el tercero abre otro grupo');
select is((select count(*)::int from public.league_members where week = '2026-12-07'), 3, 'apuntarse dos veces no duplica');
select throws_ok($$ select public.league_join('a0000000-0000-0000-0000-000000000001', '2026-12-08', 1::smallint, 2) $$,
  '23514', null, 'la semana empieza en lunes');

-- Puntos de la semana en curso y reparto: solo vale el primero.
select lives_ok($$ select public.league_scores(
  (select group_id from public.league_members where user_id = 'a0000000-0000-0000-0000-000000000001'),
  '[{"user_id": "a0000000-0000-0000-0000-000000000001", "xp": 40}]') $$, 'guarda la XP de la semana');
select ok(public.league_settle(
  (select group_id from public.league_members where user_id = 'a0000000-0000-0000-0000-000000000001'),
  '[{"user_id": "a0000000-0000-0000-0000-000000000001", "xp": 50, "rank": 1, "next_tier": 2}]'), 'cierra el grupo');
select ok(not public.league_settle(
  (select group_id from public.league_members where user_id = 'a0000000-0000-0000-0000-000000000001'),
  '[{"user_id": "a0000000-0000-0000-0000-000000000001", "xp": 0, "rank": 2, "next_tier": 0}]'), 'el segundo reparto no cambia nada');
select is((select row(xp, rank, next_tier)::text from public.league_members where user_id = 'a0000000-0000-0000-0000-000000000001'),
  row(50, 1, 2)::text, 'queda el primer reparto');

-- Eventos: forma de ProgressEvent; solo lecciones, reinicios y potenciadores de la semana (y del domingo anterior).
insert into public.progress_events (user_id, id, day, at, type, body) values
  ('a0000000-0000-0000-0000-000000000001', 'b0', '2026-12-06', '2026-12-06T23:55:00Z', 'spend', '{"item": "xp_boost", "coins": 40}'),
  ('a0000000-0000-0000-0000-000000000001', 's0', '2026-12-06', '2026-12-06T23:56:00Z', 'spend', '{"item": "shield", "coins": 100}'),
  ('a0000000-0000-0000-0000-000000000001', 'l0', '2026-12-06', '2026-12-06T23:57:00Z', 'lesson_done', '{"lesson": "u/l0", "xp": 10, "perfect": false, "combo": 0}'),
  ('a0000000-0000-0000-0000-000000000001', 'l1', '2026-12-08', '2026-12-08T12:00:00Z', 'lesson_done', '{"lesson": "u/l1", "xp": 10, "perfect": true, "combo": 3}'),
  ('a0000000-0000-0000-0000-000000000001', 'r1', '2026-12-08', '2026-12-08T12:01:00Z', 'answer', '{"verdict": "correct"}'),
  ('a0000000-0000-0000-0000-000000000001', 'l2', '2026-12-14', '2026-12-14T12:00:00Z', 'lesson_done', '{"lesson": "u/l2", "xp": 10, "perfect": false, "combo": 0}');
select is(
  (select json_agg(e ->> 'id' order by e ->> 'id')::text from json_array_elements(public.league_events(array['a0000000-0000-0000-0000-000000000001'::uuid], '2026-12-07')) e),
  '["b0", "l0", "l1"]', 'lecciones, reinicios y potenciadores de la semana y del domingo anterior; nada más');
select is(
  (select e::jsonb from json_array_elements(public.league_events(array['a0000000-0000-0000-0000-000000000001'::uuid], '2026-12-07')) e where e ->> 'id' = 'l1'),
  '{"user": "a0000000-0000-0000-0000-000000000001", "id": "l1", "day": "2026-12-08", "at": 1796731200000, "type": "lesson_done", "lesson": "u/l1", "xp": 10, "perfect": true, "combo": 3}'::jsonb,
  'con la forma de ProgressEvent');

reset role;
-- Rendimiento: 30 usuarios con un año de eventos (2 lecciones, 20 respuestas y 1 gasto al día; un reclamo por semana).
insert into auth.users (id, email)
  select ('f0000000-0000-0000-0000-' || lpad(u::text, 12, '0'))::uuid, 'perf' || u || '@test.local' from generate_series(1, 30) u;
insert into public.progress_events (user_id, id, day, at, type, body)
select ('f0000000-0000-0000-0000-' || lpad(u::text, 12, '0'))::uuid, d || '-' || k, day, day + interval '12 hours' + k * interval '1 minute',
  case when k < 2 then 'lesson_done' when k < 22 then 'answer' when k = 22 then 'spend' else 'quest_claim' end,
  case when k < 2 then '{"lesson": "u/l", "xp": 10, "perfect": false, "combo": 4}'::jsonb
       when k < 22 then '{"verdict": "correct", "lemma": "etxe", "sentence": "s_0001", "exercise": "translate"}'::jsonb
       when k = 22 then '{"item": "xp_boost", "coins": 40}'::jsonb
       else jsonb_build_object('quest', 'q', 'questDay', day, 'coins', 5) end
from generate_series(1, 30) u, generate_series(0, 364) d,
  lateral (select ('2025-12-14'::date + d) as day) x,
  generate_series(0, 23) k
where k < 23 or d % 7 = 0;
analyze public.progress_events;
set local role service_role;

create function pg_temp.league_events_ms() returns numeric language plpgsql as $$
declare
  t0 timestamptz;
  users uuid[] := array(select ('f0000000-0000-0000-0000-' || lpad(u::text, 12, '0'))::uuid from generate_series(1, 30) u);
begin
  perform public.league_events(users, '2026-12-07');
  t0 := clock_timestamp();
  perform public.league_events(users, '2026-12-07');
  return round(extract(epoch from clock_timestamp() - t0) * 1000, 1);
end;
$$;
select diag('league_events de una semana, 30 usuarios × 1 año: ' || pg_temp.league_events_ms() || ' ms');
select cmp_ok(pg_temp.league_events_ms(), '<', 200::numeric, 'un grupo de 30 con un año de eventos en menos de 200 ms');

select * from finish();
rollback;
