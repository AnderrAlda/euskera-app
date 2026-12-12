-- Foto de perfil propia (#133, sale de P43). Bucket privado `avatars`: una sola foto por usuario en `<uid>/avatar.jpg`.
-- La app la redimensiona (512 px, JPEG) antes de subirla; el bucket pone el techo de tamaño y tipo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 524288, array['image/jpeg']);

-- `avatar = 'argazkia'` es «uso mi foto»; los demás valores siguen siendo la lista fija.
alter table public.profiles drop constraint profiles_avatar_check;
alter table public.profiles add constraint profiles_avatar_check
  check (avatar in ('ardia', 'behia', 'arranoa', 'katua', 'txakurra', 'zuhaitza', 'argazkia'));

-- Escribir: solo la propia foto, con el nombre exacto (nada de carpetas ni archivos sueltos en el bucket).
create policy "avatars: subir la mía" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');
-- upsert = update; también hace falta leerla (select) para que la API pueda sobrescribirla.
create policy "avatars: cambiar la mía" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg')
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');
create policy "avatars: borrar la mía" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar.jpg');
-- Leer (P44/P54): el dueño, siempre; los demás, si es su avatar (`argazkia`) y pueden ver el perfil. La subconsulta
-- pasa por la RLS de profiles: la de un perfil oculto solo la ve su dueño. Sin sesión (anon) no se ve ninguna.
create policy "avatars: ver la mía o la de un perfil visible" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and (
      name = (select auth.uid())::text || '/avatar.jpg'
      or exists (
        select 1 from public.profiles p
        where p.id::text = (storage.foldername(name))[1] and p.avatar = 'argazkia'
      )
    )
  );

-- Borrar la cuenta: los objetos de Storage no se van en cascada y la base no deja borrarlos con SQL
-- (storage.protect_delete; el archivo se quedaría en el almacenamiento). La app borra la foto con la API de
-- Storage antes de llamar aquí, y esta función se niega mientras quede: así nunca queda una foto huérfana.
-- Borrar un usuario por otra vía (panel, auth.admin) sí la dejaría: hay que borrar antes `avatars/<uid>/`.
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sin sesión' using errcode = '42501';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'avatars' and name like me::text || '/%') then
    raise exception 'borra antes la foto de perfil' using errcode = 'P0001';
  end if;
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;
