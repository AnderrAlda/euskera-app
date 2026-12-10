-- P82: los mensajes del centro de ayuda entran en public.reports con su tema.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000002', 'jon@test.local');

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.progress_events (id, day, at, type, body) values
       ('h1', '2026-12-12', now(), 'report', '{"topic": "contenido", "text": "En la lección 2 «egun on» sale mal"}'),
       ('h2', '2026-12-12', now(), 'report', '{"topic": "cuenta", "text": "No me llega el código"}'),
       ('h3', '2026-12-12', now(), 'report', '{"topic": "pirata", "text": "?"}'),
       ('h4', '2026-12-12', now(), 'report', '{"topic": 7, "text": "?"}'),
       ('l1', '2026-12-12', now(), 'report', '{"exercise": {"version": "v", "lesson": "u_a1_01/l1", "index": 0}, "text": "x"}')
     on conflict (user_id, id) do nothing $$,
  'la app sube mensajes de la ayuda y un reporte de lección');
reset role;

select results_eq(
  $$ select event_id, topic, pack_version, lesson, exercise_index, text from public.reports
       where user_id = 'a0000000-0000-0000-0000-000000000002' order by event_id $$,
  $$ values ('h1', 'contenido', null::text, null::text, null::int, 'En la lección 2 «egun on» sale mal'),
            ('h2', 'cuenta', null, null, null, 'No me llega el código'),
            ('h3', 'otro', null, null, null, '?'),
            ('h4', 'otro', null, null, null, '?'),
            ('l1', 'contenido', 'v', 'u_a1_01/l1', 0, 'x') $$,
  'cada mensaje con su tema; sin tema es contenido y uno desconocido, otro');
select throws_ok(
  $$ update public.reports set topic = 'pirata' where event_id = 'h1' $$,
  '23514', null, 'el tema es de una lista cerrada');
select is(
  (select count(*)::int from public.reports where topic = 'contenido' and status = 'nuevo'
     and user_id = 'a0000000-0000-0000-0000-000000000002'),
  2, 'los mantenedores filtran los fallos de contenido pendientes');

select * from finish();
rollback;
