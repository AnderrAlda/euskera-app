-- P43: borrar la cuenta deja la base sin datos del usuario y no toca los de otro; el avatar y el reinicio.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local');
insert into public.progress_events (user_id, id, day, at, type) values
  ('a0000000-0000-0000-0000-000000000001', 'a1', '2026-12-10', now(), 'answer'),
  ('a0000000-0000-0000-0000-000000000001', 'a2', '2026-12-10', now(), 'lesson_done'),
  ('b0000000-0000-0000-0000-000000000002', 'b1', '2026-12-10', now(), 'answer');

-- Sin sesión no se puede borrar nada.
set local role anon;
select throws_ok($$ select public.delete_account() $$, '42501', null, 'anon no puede llamar a delete_account');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$ update public.profiles set display_name = 'Ane', avatar = 'katua' where id = auth.uid() $$,
  'cambia su nombre y su avatar');
update public.profiles set avatar = 'ardia', display_name = 'Pirata' where id = 'b0000000-0000-0000-0000-000000000002';
select throws_ok(
  $$ update public.profiles set avatar = 'dragoia' where id = auth.uid() $$,
  '23514', null, 'un avatar fuera de la lista no entra');
select lives_ok(
  $$ insert into public.progress_events (id, day, at, type) values ('a3', '2026-12-10', now(), 'reset') $$,
  'admite el evento reset');
select lives_ok($$ select public.delete_account() $$, 'borra su propia cuenta');
select is((select count(*)::int from public.progress_events), 0, 'ya no ve ningún evento');
reset role;

select is((select count(*)::int from auth.users where id = 'a0000000-0000-0000-0000-000000000001'), 0, 'la cuenta no existe');
select is((select count(*)::int from public.profiles where id = 'a0000000-0000-0000-0000-000000000001'), 0, 'ni su perfil');
select is((select count(*)::int from public.progress_events where user_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'ni sus eventos');
select is((select count(*)::int from public.progress_events where user_id = 'b0000000-0000-0000-0000-000000000002'), 1, 'los eventos de otro siguen');
select is((select count(*)::int from public.profiles where id = 'b0000000-0000-0000-0000-000000000002'), 1, 'y su perfil también');
select is((select avatar from public.profiles where id = 'b0000000-0000-0000-0000-000000000002'), null, 'nadie cambió el perfil de otro');

select * from finish();
rollback;
