-- Ligas semanales (roadmap P49, ADR 0002). Solo las toca la función edge `liga` con service_role:
-- los usuarios no leen ni escriben estas tablas (RLS activa sin políticas y sin permisos).
-- La XP de cada miembro la calcula la función con packages/core a partir de progress_events,
-- nunca a partir de un total que envíe el cliente.

create table public.league_groups (
  id bigint generated always as identity primary key,
  -- Lunes de la semana (por el día local de los eventos).
  week date not null check (extract(isodow from week) = 1),
  -- 0..5 ligas normales, 6 torneo de élite (LEAGUE_RULES.TIERS en packages/core).
  tier smallint not null check (tier between 0 and 6),
  -- Cuándo se repartieron ascensos y descensos; a partir de ahí el grupo no cambia.
  settled_at timestamptz
);

create index league_groups_week_tier on public.league_groups (week, tier);

create table public.league_members (
  user_id uuid not null references public.profiles (id) on delete cascade,
  week date not null,
  group_id bigint not null references public.league_groups (id) on delete cascade,
  xp int not null default 0 check (xp between 0 and 100000000),
  -- Lo ponen el reparto (league_settle): puesto final y liga de la semana siguiente.
  rank int check (rank between 1 and 1000),
  next_tier smallint check (next_tier between 0 and 6),
  primary key (user_id, week)
);

create index league_members_group on public.league_members (group_id);

comment on table public.league_members is 'Quién está en qué grupo de liga cada semana. Lo escribe solo la función edge liga.';

alter table public.league_groups enable row level security;
alter table public.league_members enable row level security;
revoke all on public.league_groups, public.league_members from anon, authenticated;

-- Entra en un grupo de la semana y la liga con hueco (o crea uno). Si ya estaba, devuelve su grupo.
-- El cerrojo por semana y liga evita que dos altas a la vez pasen del tamaño del grupo.
create function public.league_join(p_user uuid, p_week date, p_tier smallint, p_size int)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  g bigint;
begin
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

-- Para la XP semanal (weeklyXp de packages/core) basta con las lecciones, los reinicios y los potenciadores
-- de la semana y del domingo anterior. Busca por (user_id, day): un año de eventos no la frena.
create index progress_events_user_day on public.progress_events (user_id, day);

-- Esos eventos de los usuarios, ya con la forma de ProgressEvent (más `user`), para la semana que empieza en p_week.
create function public.league_events(p_users uuid[], p_week date)
returns json
language sql
stable
set search_path = ''
as $$
  select coalesce(json_agg(
    e.body || jsonb_build_object('user', e.user_id, 'id', e.id, 'day', e.day, 'at', (extract(epoch from e.at) * 1000)::bigint, 'type', e.type)
  ), '[]')
  from public.progress_events e
  where e.user_id = any (p_users) and e.day between p_week - 1 and p_week + 6
    and (e.type in ('lesson_done', 'reset') or (e.type = 'spend' and e.body ->> 'item' = 'xp_boost'));
$$;

-- La XP de la semana en curso de cada miembro (`[{user_id, xp}]`). No toca grupos ya repartidos.
create function public.league_scores(p_group bigint, p_scores jsonb)
returns void
language sql
set search_path = ''
as $$
  update public.league_members m set xp = s.xp
  from jsonb_to_recordset(p_scores) as s (user_id uuid, xp int), public.league_groups g
  where m.group_id = p_group and m.user_id = s.user_id and g.id = p_group and g.settled_at is null;
$$;

-- Cierra un grupo con el reparto (`[{user_id, xp, rank, next_tier}]`). Solo vale la primera vez:
-- si dos miembros lo cierran a la vez, gana el primero y el segundo recibe false.
create function public.league_settle(p_group bigint, p_results jsonb)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.league_groups set settled_at = now() where id = p_group and settled_at is null;
  if not found then
    return false;
  end if;
  update public.league_members m set xp = r.xp, rank = r.rank, next_tier = r.next_tier
  from jsonb_to_recordset(p_results) as r (user_id uuid, xp int, rank int, next_tier smallint)
  where m.group_id = p_group and m.user_id = r.user_id;
  return true;
end;
$$;

revoke execute on function public.league_join(uuid, date, smallint, int), public.league_events(uuid[], date),
  public.league_scores(bigint, jsonb), public.league_settle(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.league_join(uuid, date, smallint, int), public.league_events(uuid[], date),
  public.league_scores(bigint, jsonb), public.league_settle(bigint, jsonb) to service_role;
