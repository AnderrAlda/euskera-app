-- P66: la suscripción la escribe solo el webhook, en orden, y cada usuario solo ve la suya.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local');

-- El webhook (service_role) aplica eventos.
set local role service_role;
select is(public.apply_subscription('a0000000-0000-0000-0000-000000000001', 'premium', '2027-01-16T10:00:00Z', true, true, false, '2026-12-16T10:00:00Z'),
  true, 'aplica la compra con prueba');
select is(public.apply_subscription('a0000000-0000-0000-0000-000000000001', 'premium', '2027-01-16T10:00:00Z', true, true, false, '2026-12-16T10:00:00Z'),
  false, 'el mismo evento repetido no cambia nada');
select is(public.apply_subscription('a0000000-0000-0000-0000-000000000001', 'premium', '2027-01-16T10:00:00Z', false, false, false, '2026-12-17T10:00:00Z'),
  true, 'aplica la cancelación posterior');
select is(public.apply_subscription('a0000000-0000-0000-0000-000000000001', 'premium', '2027-01-16T10:00:00Z', true, true, false, '2026-12-16T12:00:00Z'),
  false, 'un evento anterior que llega tarde no la deshace');
select is((select will_renew from public.subscriptions where user_id = 'a0000000-0000-0000-0000-000000000001'),
  false, 'queda la cancelación');
select is(public.apply_subscription('c0000000-0000-0000-0000-000000000009', 'premium', null, false, false, false, '2026-12-16T10:00:00Z'),
  false, 'un usuario que no existe no crea fila');
select lives_ok($$ select public.apply_subscription('b0000000-0000-0000-0000-000000000002', 'premium_ia', null, false, true, true, '2026-12-16T10:00:00Z') $$,
  'Jon tiene el plan con IA familiar');
select throws_ok($$ select public.apply_subscription('b0000000-0000-0000-0000-000000000002', 'oro', null, false, true, false, '2026-12-18T10:00:00Z') $$,
  '23514', null, 'solo planes conocidos');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select results_eq($$ select user_id::text, plan from public.subscriptions $$,
  $$ values ('a0000000-0000-0000-0000-000000000001', 'premium') $$, 'Ane solo ve la suya');
select throws_ok($$ update public.subscriptions set expires_at = null $$, '42501', null, 'y no se la alarga');
select throws_ok($$ insert into public.subscriptions (user_id, plan, event_at) values ('a0000000-0000-0000-0000-000000000001', 'premium_ia', now()) $$,
  '42501', null, 'ni se la crea');
select throws_ok($$ select public.apply_subscription('a0000000-0000-0000-0000-000000000001', 'premium_ia', null, false, true, false, now()) $$,
  '42501', null, 'ni llama al webhook por su cuenta');
reset role;

set local role anon;
select throws_ok($$ select * from public.subscriptions $$, '42501', null, 'anon no lee suscripciones');
reset role;

select * from finish();
rollback;
