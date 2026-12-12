-- P54: un perfil oculto solo lo ve su dueño; salir de las ligas deja la plaza abierta y no deja volver a entrar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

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
select is((select row(hidden, leagues)::text from public.my_privacy()), '(f,t)', 'por defecto, visible y en las ligas');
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
select throws_ok($$ select leagues from public.profiles $$, '42501', null, 'ni quién ha salido de las ligas');
reset role;
set local role anon;
select throws_ok($$ select public.my_privacy() $$, '42501', null, 'my_privacy solo con sesión');
reset role;

-- Ligas: Jon en un grupo cerrado y en otro de una semana pasada aún sin cerrar (cierre perezoso); los dos en la de esta semana.
reset role;
create temp table w as select date_trunc('week', now() at time zone 'utc')::date as now_w;
grant select on w to service_role, authenticated;
set local role service_role;
select is(public.league_join('b0000000-0000-0000-0000-000000000002', (select now_w - 21 from w), 0::smallint, 30) is not null, true, 'Jon entra en una liga');
update public.league_groups set settled_at = now();
select public.league_join('b0000000-0000-0000-0000-000000000002', (select now_w - 7 from w), 0::smallint, 30);
select public.league_join('a0000000-0000-0000-0000-000000000001', (select now_w from w), 0::smallint, 30);
select public.league_join('b0000000-0000-0000-0000-000000000002', (select now_w from w), 0::smallint, 30);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';
select lives_ok($$ update public.profiles set leagues = false where id = auth.uid() $$, 'sale de las ligas');
reset role;
select is(
  (select array_agg(week order by week) from public.league_members where user_id = 'b0000000-0000-0000-0000-000000000002'),
  (select array[now_w - 21, now_w - 7] from w), 'deja la plaza de esta semana; las pasadas, cerradas o no, no cambian');
select is((select count(*)::int from public.league_members where week = (select now_w from w)), 1, 'Ane sigue en su grupo');
set local role service_role;
select is(public.league_join('b0000000-0000-0000-0000-000000000002', (select now_w from w), 0::smallint, 30), null, 'fuera de las ligas no entra');
reset role;
update public.profiles set leagues = true where id = 'b0000000-0000-0000-0000-000000000002';
set local role service_role;
select is(public.league_join('b0000000-0000-0000-0000-000000000002', (select now_w from w), 0::smallint, 30) is not null, true, 'al volver, entra');

select * from finish();
