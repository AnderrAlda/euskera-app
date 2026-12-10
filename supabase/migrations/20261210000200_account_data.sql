-- Editar el perfil, reiniciar el progreso y borrar la cuenta (roadmap P43, RGPD).

-- Avatar elegido de una lista fija (la foto propia queda para más adelante). Lo cambia el propio usuario.
alter table public.profiles
  add column avatar text check (avatar in ('ardia', 'behia', 'arranoa', 'katua', 'txakurra', 'zuhaitza'));
grant update (avatar) on public.profiles to authenticated;

-- Reiniciar el progreso es un evento más (ADR 0005): el registro sigue creciendo y la derivación ignora lo anterior.
alter table public.progress_events drop constraint progress_events_type_check;
alter table public.progress_events add constraint progress_events_type_check
  check (type in ('lesson_done', 'answer', 'spend', 'report', 'quest_claim', 'placement', 'chest_open', 'reset'));

-- Borra la cuenta de quien llama. El perfil y los eventos se van en cascada (on delete cascade a auth.users).
-- security definer: el usuario no puede tocar auth.users, y la función solo borra la fila de auth.uid().
create function public.delete_account()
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
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;
