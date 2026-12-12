-- P54: un perfil oculto solo lo ve su dueño; salir de las ligas deja la plaza abierta y no deja volver a entrar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'ane@test.local'),
  ('b0000000-0000-0000-0000-000000000002', 'jon@test.local');
update public.profiles set display_name = 'Ane' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set display_name = 'Jon', invite_code = 'jon000000001' where id = 'b0000000-0000-0000-0000-000000000002';
insert into public.follows (follower, followee) values
  ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001');

-- Jon oculta su perfil.
set local role authenticated;
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select is((select row(hidden, leagues)::text from public.profiles where id = auth.uid()), '(f,t)', 'por defecto, visible y en las ligas');
select lives_ok($$ update public.profiles set hidden = true where id = auth.uid() $$, 'oculta su perfil');
select is((select display_name from public.profiles where id = auth.uid()), 'Jon', 'su dueño lo sigue viendo');
select is((select count(*)::int from public.follows where follower = auth.uid()), 1, 'y sus seguimientos siguen ahí');

-- Ane no lo ve por ningún camino.
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select is((select count(*)::int from public.profiles where display_name ilike '%jon%'), 0, 'no sale en las búsquedas');
select is((select count(*)::int from public.profiles where id = 'b0000000-0000-0000-0000-000000000002'), 0, 'ni pidiéndolo por su id');
select is(public.profile_by_invite('jon000000001'), null, 'ni por el enlace de invitación');
select is(
  (select count(*)::int from public.follows f join public.profiles p on p.id = f.followee where f.follower = auth.uid()),
  0, 'ni en su lista de amigos');
update public.profiles set hidden = false where id = 'b0000000-0000-0000-0000-000000000002';
reset role;
select is((select hidden from public.profiles where id = 'b0000000-0000-0000-0000-000000000002'), true, 'otro no lo vuelve visible');

-- Jon lo vuelve a mostrar.
set local role authenticated;
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
update public.profiles set hidden = false where id = auth.uid();
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';
select is((select count(*)::int from public.profiles where display_name ilike '%jon%'), 1, 'al mostrarlo vuelve a salir');
select throws_ok($$ select invite_code from public.profiles $$, '42501', null, 'el código sigue sin leerse');

-- Ligas: los dos en un grupo abierto y Jon además en uno ya cerrado.
reset role;
set local role service_role;
select is(public.league_join('b0000000-0000-0000-0000-000000000002', '2026-11-30', 0::smallint, 30) is not null, true, 'Jon entra en una liga');
update public.league_groups set settled_at = now();
select public.league_join('a0000000-0000-0000-0000-000000000001', '2026-12-07', 0::smallint, 30);
select public.league_join('b0000000-0000-0000-0000-000000000002', '2026-12-07', 0::smallint, 30);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select lives_ok($$ update public.profiles set leagues = false where id = auth.uid() $$, 'sale de las ligas');
reset role;
select is(
  (select array_agg(week order by week)::text from public.league_members where user_id = 'b0000000-0000-0000-0000-000000000002'),
  '{2026-11-30}', 'deja la plaza del grupo abierto; el cerrado no cambia');
select is((select count(*)::int from public.league_members where week = '2026-12-07'), 1, 'Ane sigue en su grupo');
set local role service_role;
select is(public.league_join('b0000000-0000-0000-0000-000000000002', '2026-12-07', 0::smallint, 30), null, 'fuera de las ligas no entra');
reset role;
update public.profiles set leagues = true where id = 'b0000000-0000-0000-0000-000000000002';
set local role service_role;
select is(public.league_join('b0000000-0000-0000-0000-000000000002', '2026-12-07', 0::smallint, 30) is not null, true, 'al volver, entra');

select * from finish();
