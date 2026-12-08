-- Quién ve y escribe qué. Cada usuario solo lee y escribe lo suyo.
-- Los eventos no se actualizan ni se borran desde la API: solo crecen y se van con la cuenta.

alter table public.profiles enable row level security;
alter table public.progress_events enable row level security;

-- Supabase concede por defecto todo a anon y authenticated en lo nuevo de public: cada tabla,
-- función o secuencia futura tendrá que dar sus permisos a mano.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;

revoke all on public.profiles, public.progress_events from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Solo insert (ON CONFLICT DO NOTHING): el cliente sube con upsert e ignoreDuplicates; un upsert que
-- fusiona necesita update y falla a propósito. received_at lo pone siempre el servidor.
grant select on public.progress_events to authenticated;
grant insert (user_id, id, day, at, type, body) on public.progress_events to authenticated;

create policy "perfil propio: leer" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "perfil propio: cambiar" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "eventos propios: leer" on public.progress_events
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "eventos propios: añadir" on public.progress_events
  for insert to authenticated
  with check (user_id = (select auth.uid()));
