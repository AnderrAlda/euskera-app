-- Privacidad social (roadmap P54): ocultar el perfil y salir de las ligas.
--
-- - hidden: un perfil oculto solo lo ve su dueño. No sale en las búsquedas, ni por el enlace de invitación, ni en la
--   lista de amigos de quien lo seguía, ni en duelos y felicitaciones (la app muestra «Sin nombre» o «Alguien»).
--   Sus seguimientos siguen ahí: al volver a mostrarlo, todo vuelve como estaba.
-- - leagues: fuera de las ligas no se entra en ningún grupo. Al salir se deja la plaza de la semana en curso
--   (el resto del grupo deja de verle); las semanas pasadas no cambian. Al volver, se entra la siguiente vez que se
--   termina una lección, en la liga que tocaba.

alter table public.profiles
  add column hidden boolean not null default false,
  add column leagues boolean not null default true;

-- Solo se cambian; para leerlos, my_privacy(). Con permiso de lectura por columna, cualquiera vería quién salió de las ligas.
grant update (hidden, leagues) on public.profiles to authenticated;

-- Los ajustes de privacidad de quien llama.
create function public.my_privacy()
returns table (hidden boolean, leagues boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.hidden, p.leagues from public.profiles p where p.id = auth.uid();
$$;

revoke all on function public.my_privacy() from public, anon, authenticated;
grant execute on function public.my_privacy() to authenticated;

drop policy "perfiles: leer lo público" on public.profiles;
create policy "perfiles: leer lo público" on public.profiles
  for select to authenticated
  using (not hidden or id = (select auth.uid()));

-- Que tampoco devuelva el id de un perfil oculto (no sirve de nada sin poder leerlo, pero no hace falta darlo).
create or replace function public.profile_by_invite(code text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.profiles where auth.uid() is not null and invite_code = code and not hidden;
$$;

-- Salir de las ligas: deja la plaza en los grupos abiertos.
create function public.leave_open_leagues()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.league_members m
  using public.league_groups g
  where m.user_id = new.id and g.id = m.group_id and g.settled_at is null
    -- Solo la semana en curso (lunes UTC, como la función liga): una semana pasada aún sin cerrar (el cierre es
    -- perezoso) se reparte con él dentro, para que no pierda su ascenso o descenso.
    and m.week >= date_trunc('week', now() at time zone 'utc')::date;
  return new;
end;
$$;

revoke all on function public.leave_open_leagues() from public, anon, authenticated;

create trigger profiles_leave_leagues
  after update of leagues on public.profiles
  for each row when (old.leagues and not new.leagues)
  execute function public.leave_open_leagues();

-- Quien ha salido de las ligas no entra (null). Leer `leagues` con `for share` espera a un cambio en curso del perfil,
-- así que un alta y una salida a la vez no dejan a nadie dentro.
create or replace function public.league_join(p_user uuid, p_week date, p_tier smallint, p_size int)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  g bigint;
begin
  if not coalesce((select p.leagues from public.profiles p where p.id = p_user for share), false) then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtext('league_join'), hashtext(p_week::text || '/' || p_tier::text));
  select m.group_id into g from public.league_members m where m.user_id = p_user and m.week = p_week;
  if found then
    return g;
  end if;
  select lg.id into g
  from public.league_groups lg
  where lg.week = p_week and lg.tier = p_tier and lg.settled_at is null
    and (select count(*) from public.league_members m where m.group_id = lg.id) < p_size
  order by lg.id
  limit 1;
  if g is null then
    insert into public.league_groups (week, tier) values (p_week, p_tier) returning id into g;
  end if;
  insert into public.league_members (user_id, week, group_id) values (p_user, p_week, g);
  return g;
end;
$$;
