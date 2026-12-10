-- P47: los eventos report que sube la app aparecen en public.reports, que solo leen los mantenedores.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local');

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
-- Lo que sube la app: upsert que ignora duplicados (progress/remote.ts), dos veces.
select lives_ok(
  $$ insert into public.progress_events (id, day, at, type, body) values
       ('r1', '2026-12-10', '2026-12-10T10:00:00Z', 'report',
        '{"exercise": {"version": "abc123", "lesson": "u_a1_01/l1", "index": 3}, "text": "«Kafe bat» también vale"}'),
       ('a1', '2026-12-10', now(), 'answer', '{"verdict": "wrong", "words": [], "tags": []}')
     on conflict (user_id, id) do nothing $$,
  'la app sube un reporte y una respuesta');
select lives_ok(
  $$ insert into public.progress_events (id, day, at, type, body) values
       ('r1', '2026-12-10', '2026-12-10T10:00:00Z', 'report', '{"text": "otra vez"}')
     on conflict (user_id, id) do nothing $$,
  'reenviar el mismo reporte no falla');
select throws_ok($$ select * from public.reports $$, '42501', null, 'el usuario no lee la tabla de reportes');
select throws_ok(
  $$ insert into public.reports (user_id, event_id, text, reported_at) values (auth.uid(), 'x', 'x', now()) $$,
  '42501', null, 'ni escribe en ella directamente');
-- Un cuerpo raro no bloquea la sincronización: el reporte entra con lo que se pueda leer.
select lives_ok(
  $$ insert into public.progress_events (id, day, at, type, body) values
       ('r2', '2026-12-10', now(), 'report', '{"exercise": {"index": "tres"}, "text": 7}'),
       ('r3', '2026-12-10', now(), 'report', '{"exercise": [], "text": null}'),
       ('r4', '2026-12-10', now(), 'report', jsonb_build_object('exercise', jsonb_build_object('index', -1, 'version', 5), 'text', repeat('x', 600))),
       ('r5', '2026-12-10', now(), 'report', '{"exercise": {"index": 1e20, "lesson": null}}'),
       ('r6', '2026-12-10', now(), 'report', '{"exercise": {"index": 2.5}}') $$,
  'un reporte con un cuerpo inesperado no falla');
reset role;

select results_eq(
  $$ select event_id, pack_version, lesson, exercise_index, text, reported_at, status
       from public.reports where event_id = 'r1' $$,
  $$ values ('r1', 'abc123', 'u_a1_01/l1', 3, '«Kafe bat» también vale', '2026-12-10T10:00:00Z'::timestamptz, 'nuevo') $$,
  'el reporte aparece en la tabla, una sola vez y con el texto original');
select results_eq(
  $$ select pack_version, lesson, exercise_index, text from public.reports where event_id = 'r2' $$,
  $$ values (null::text, null::text, null::int, '7') $$,
  'del cuerpo inesperado guarda lo que puede');
select results_eq(
  $$ select event_id, pack_version, lesson, exercise_index, char_length(text) from public.reports
       where event_id in ('r3', 'r4', 'r5', 'r6') order by event_id $$,
  $$ values ('r3', null::text, null::text, null::int, 0), ('r4', null, null, null, 500),
            ('r5', null, null, null, 0), ('r6', null, null, null, 0) $$,
  'índices negativos, enormes o decimales no se guardan y el texto se corta a 500');
select is((select count(*)::int from public.reports), 6, 'solo los eventos report entran');

select lives_ok(
  $$ update public.reports set status = 'confirmado', rule = 'signos-de-apertura' where event_id = 'r1' $$,
  'un mantenedor lo confirma y anota la regla');
select throws_ok(
  $$ update public.reports set status = 'quizas' where event_id = 'r1' $$,
  '23514', null, 'el estado es de una lista cerrada');

delete from auth.users where id = 'a0000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.reports), 0, 'borrar la cuenta borra sus reportes');

select * from finish();
rollback;
