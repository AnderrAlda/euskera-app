-- Perfil público, seguir y buscar amigos (roadmap P48).
--
-- Qué ve cada uno:
-- - Cualquiera con sesión lee de cualquier perfil SOLO las columnas públicas (permisos por columna): nombre, avatar,
--   racha, XP, nivel, insignias y el motivo si su dueño lo ha querido mostrar. Sin sesión no se lee nada.
-- - created_at y el código de invitación no se leen desde la API; el propio usuario pide su código con my_invite_code().
-- - Los seguimientos los ven las dos personas implicadas, nadie más. Solo uno mismo sigue o deja de seguir.
--
-- El resumen (racha, XP, nivel, insignias) lo calcula la app desde el registro (ADR 0005) y lo publica el propio usuario:
-- es para enseñarlo, no para competir. Las ligas (P49) calculan la XP en el servidor y no se fían de esto.
-- Cualquiera con una cuenta puede recorrer todos los perfiles públicos (es una búsqueda abierta). Ocultar el perfil llega
-- con P55, que conviene tener antes de publicar la app; también bloquear, denunciar perfiles y topar los seguimientos.

alter table public.profiles
  add column streak int not null default 0 check (streak between 0 and 100000),
  add column xp int not null default 0 check (xp between 0 and 100000000),
  add column cefr text check (cefr in ('A1', 'A2', 'B1', 'B2')),
  add column level_score int check (level_score between 0 and 1000),
  add column badges text[] not null default '{}'
    check (cardinality(badges) <= 30 and octet_length(array_to_string(badges, '|')) <= 600),
  -- Solo si el usuario quiere mostrarlo; null = no se muestra.
  add column reason text check (reason in ('trabajo', 'familia', 'vivir', 'identidad')),
  -- Para el enlace de invitación (48 bits al azar). No protege nada: lleva a un perfil que cualquiera con sesión ya puede buscar.
  add column invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);

comment on column public.profiles.xp is 'Declarado por el propio usuario para su perfil público. No sirve para ligas ni premios (P49 calcula la XP desde progress_events).';
comment on column public.profiles.streak is 'Declarado por el propio usuario para su perfil público. No sirve para ligas ni premios.';

revoke select on public.profiles from authenticated;
grant select (id, display_name, avatar, streak, xp, cefr, level_score, badges, reason) on public.profiles to authenticated;
grant update (streak, xp, cefr, level_score, badges, reason) on public.profiles to authenticated;

drop policy "perfil propio: leer" on public.profiles;
create policy "perfiles: leer lo público" on public.profiles
  for select to authenticated
  using (true);

create table public.follows (
  follower uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followee uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);

comment on table public.follows is 'Quién sigue a quién. Lo ven los dos; solo el que sigue lo crea o lo borra.';

create index follows_followee on public.follows (followee);

alter table public.follows enable row level security;
grant select, delete on public.follows to authenticated;
grant insert (follower, followee) on public.follows to authenticated;

create policy "seguir: ver los míos" on public.follows
  for select to authenticated
  using (follower = (select auth.uid()) or followee = (select auth.uid()));

create policy "seguir: solo yo" on public.follows
  for insert to authenticated
  with check (follower = (select auth.uid()));

create policy "dejar de seguir: solo yo" on public.follows
  for delete to authenticated
  using (follower = (select auth.uid()));

-- El código de invitación de quien llama.
create function public.my_invite_code()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select invite_code from public.profiles where id = auth.uid();
$$;

-- De un código de invitación al perfil (su id). Solo con sesión; un código que no existe da null.
create function public.profile_by_invite(code text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.profiles where auth.uid() is not null and invite_code = code;
$$;

revoke all on function public.my_invite_code(), public.profile_by_invite(text) from public, anon, authenticated;
grant execute on function public.my_invite_code(), public.profile_by_invite(text) to authenticated;
