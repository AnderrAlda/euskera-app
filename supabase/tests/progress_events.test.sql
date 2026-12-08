-- Criterios 1, 2 y 4 del ADR 0002, comprobados como usuarios reales con RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local');

select is((select count(*)::int from public.profiles), 2, 'crear la cuenta crea su perfil');

-- Ane sube 1000 eventos; el dispositivo los reenvía todos (sync repetida).
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';

create temporary view ane_lote as
  select 'ev-' || n as id, date '2026-12-01' + (n % 7) as day,
         timestamptz '2026-12-01 10:00+00' + n * interval '1 minute' as at,
         'answer' as type,
         jsonb_build_object('verdict', 'correct', 'words', jsonb_build_array('etxe'), 'tags', '[]'::jsonb) as body
  from generate_series(1, 1000) as n;

select lives_ok(
  $$ insert into public.progress_events (id, day, at, type, body) select * from ane_lote
     on conflict (user_id, id) do nothing $$,
  'criterio 1: primer upsert de 1000 eventos');
select lives_ok(
  $$ insert into public.progress_events (id, day, at, type, body) select * from ane_lote
     on conflict (user_id, id) do nothing $$,
  'criterio 1: segundo upsert de los mismos 1000 eventos');
select is((select count(*)::int from public.progress_events), 1000, 'criterio 1: quedan exactamente 1000 filas');
select is((select count(distinct user_id)::int from public.progress_events), 1, 'user_id lo pone auth.uid()');

-- Criterio 2: Ane no escribe eventos de Jon.
select throws_ok(
  $$ insert into public.progress_events (user_id, id, day, at, type)
     values ('b0000000-0000-0000-0000-000000000002', 'falso', '2026-12-01', now(), 'lesson_done') $$,
  '42501', null, 'criterio 2: no inserta eventos a nombre de otro');
select throws_ok(
  $$ update public.progress_events set day = '2026-01-01' where id = 'ev-1' $$,
  '42501', null, 'los eventos no se modifican');
select throws_ok(
  $$ delete from public.progress_events where id = 'ev-1' $$,
  '42501', null, 'los eventos no se borran desde la API');
select throws_ok(
  $$ update public.profiles set id = 'b0000000-0000-0000-0000-000000000002' $$,
  '42501', null, 'el id del perfil no se cambia');
select lives_ok(
  $$ update public.profiles set display_name = 'Ane' $$,
  'cambia el nombre de su perfil');
select throws_ok(
  $$ insert into public.progress_events (id, day, at, type) values ('raro', '2026-12-01', now(), 'hack') $$,
  '23514', null, 'tipo de evento desconocido rechazado');

-- Jon usa un id que ya existe en la cuenta de Ane: no choca con el de ella.
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is((select count(*)::int from public.progress_events), 0, 'Jon no ve los eventos de Ane');
select is((select count(*)::int from public.profiles), 1, 'Jon solo ve su perfil');
update public.profiles set display_name = 'Pirata' where id = 'a0000000-0000-0000-0000-000000000001';
select lives_ok(
  $$ insert into public.progress_events (id, day, at, type, body)
     values ('ev-1', '2026-12-02', now(), 'lesson_done', '{"lesson": "a1-01", "xp": 10, "perfect": true, "combo": 5}') $$,
  'un id repetido en otra cuenta no choca');
select is((select count(*)::int from public.progress_events), 1, 'Jon tiene su evento');

-- Sin sesión no se lee ni se escribe nada.
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$ select * from public.progress_events $$, '42501', null, 'anon no lee eventos');
select throws_ok(
  $$ insert into public.progress_events (user_id, id, day, at, type)
     values ('a0000000-0000-0000-0000-000000000001', 'x', '2026-12-01', now(), 'answer') $$,
  '42501', null, 'anon no escribe eventos');

-- Criterio 4: borrar la cuenta borra sus datos en cascada, y solo los suyos.
reset role;
select is((select display_name from public.profiles where id = 'a0000000-0000-0000-0000-000000000001'), 'Ane',
  'Jon no cambió el perfil de Ane');
delete from auth.users where id = 'a0000000-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from public.progress_events where user_id = 'a0000000-0000-0000-0000-000000000001')
  + (select count(*)::int from public.profiles where id = 'a0000000-0000-0000-0000-000000000001'),
  0, 'criterio 4: borrar la cuenta borra su perfil y sus eventos');
select is((select count(*)::int from public.progress_events), 1, 'los datos de Jon siguen ahí');

select * from finish();
rollback;
