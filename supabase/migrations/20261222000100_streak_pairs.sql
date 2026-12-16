-- Racha compartida y reto semanal entre dos amigos (roadmap P51).
--
-- Quién invita: solo en tu nombre y solo a alguien a quien sigues (como retar, P52), con una pareja como mucho por dúo.
-- Quién responde: el invitado acepta; rechazar o terminar es borrar la fila, y eso lo puede hacer cualquiera de los dos.
-- Quién ve qué: la pareja la ven sus dos miembros. Los días en que practicó cada uno (pair_days) los ven solo los dos
-- miembros de una pareja aceptada y solo desde que empezó: aceptar es consentir enseñarlos. Nada más del registro.
-- La racha y el reto los calcula la app (packages/core/src/pair.ts): es un juego entre amigos, no da premios.
-- Límites conocidos: los días salen de progress_events, que escribe el propio usuario (se pueden inventar, como en los
-- duelos); dejar de seguir u ocultar el perfil no termina la pareja (se termina con «Dejar de caminar juntos»); y no hay
-- tope de invitaciones tras un rechazo. Anti-abuso y bloqueos quedan para P55.

create table public.streak_pairs (
  id uuid primary key default gen_random_uuid(),
  inviter uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  partner uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  check (inviter <> partner)
);

comment on table public.streak_pairs is 'Rachas compartidas entre dos personas. Las ven sus miembros; invita quien sigue al otro, acepta el invitado y cualquiera de los dos la termina.';

create unique index streak_pairs_one_per_duo on public.streak_pairs (least(inviter, partner), greatest(inviter, partner));
create index streak_pairs_partner on public.streak_pairs (partner);

-- Aceptar fija el inicio; no hay otros cambios.
create function public.streak_pairs_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status <> 'pending' or new.status <> 'active' then
    raise exception 'la invitación ya está respondida' using errcode = '42501';
  end if;
  if new.inviter <> old.inviter or new.partner <> old.partner or new.created_at <> old.created_at then
    raise exception 'solo cambia el estado' using errcode = '42501';
  end if;
  new.started_at := now();
  return new;
end $$;
create trigger streak_pairs_before_update before update on public.streak_pairs for each row execute function public.streak_pairs_before_update();

alter table public.streak_pairs enable row level security;
grant select, delete on public.streak_pairs to authenticated;
grant insert (id, partner) on public.streak_pairs to authenticated;
grant update (status) on public.streak_pairs to authenticated;

create policy "parejas: ver las mías" on public.streak_pairs
  for select to authenticated
  using (inviter = (select auth.uid()) or partner = (select auth.uid()));

create policy "invitar: a quien sigo" on public.streak_pairs
  for insert to authenticated
  with check (
    inviter = (select auth.uid())
    and status = 'pending'
    and exists (select 1 from public.follows f where f.follower = (select auth.uid()) and f.followee = partner)
  );

create policy "aceptar: el invitado" on public.streak_pairs
  for update to authenticated
  using (partner = (select auth.uid()) and status = 'pending')
  with check (partner = (select auth.uid()));

create policy "rechazar o terminar: los dos" on public.streak_pairs
  for delete to authenticated
  using (inviter = (select auth.uid()) or partner = (select auth.uid()));

-- Los días con al menos una lección o práctica terminada de los dos miembros de una pareja aceptada de quien llama,
-- desde el día antes de empezar (en UTC: la app recorta con el día local en que empezó). Otra pareja: nada.
create function public.pair_days(p_pair uuid)
returns table (user_id uuid, day date)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct e.user_id, e.day
  from public.streak_pairs p
  join public.progress_events e on e.user_id in (p.inviter, p.partner)
  where p.id = p_pair
    and p.status = 'active'
    and (select auth.uid()) in (p.inviter, p.partner)
    and e.type in ('lesson_done', 'practice_done')
    and e.day >= (p.started_at at time zone 'UTC')::date - 1
  order by e.day, e.user_id;
$$;

revoke all on function public.pair_days(uuid) from public, anon, authenticated;
grant execute on function public.pair_days(uuid) to authenticated;
