-- Quién ve y escribe qué. Cada usuario solo lee y escribe lo suyo.
-- Los eventos no se actualizan ni se borran desde la API: solo crecen y se van con la cuenta.

alter table public.profiles enable row level security;
alter table public.progress_events enable row level security;

revoke all on public.profiles, public.progress_events from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

grant select, insert on public.progress_events to authenticated;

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
