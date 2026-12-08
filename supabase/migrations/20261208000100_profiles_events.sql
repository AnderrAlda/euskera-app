-- Perfiles y copia de los eventos de progreso (ADR 0002 y ADR 0005).
-- El registro de eventos es la fuente de verdad: el servidor guarda una copia que solo crece,
-- con un upsert por (user_id, id). Nada se modifica ni se borra salvo al borrar la cuenta.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);

comment on table public.profiles is 'Un perfil por cuenta. Se crea con la cuenta y se borra con ella.';

create table public.progress_events (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Id generado en el dispositivo (ProgressEvent.id de packages/core).
  id text not null check (char_length(id) between 1 and 64),
  -- Día local del dispositivo en que ocurrió (ProgressEvent.day).
  day date not null,
  -- Instante en que ocurrió (ProgressEvent.at).
  at timestamptz not null,
  type text not null check (type in ('lesson_done', 'answer', 'spend')),
  -- El resto del cuerpo del evento (EventBody sin type).
  body jsonb not null default '{}' check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 4096),
  -- Cuándo lo recibió el servidor; lo pone la base de datos.
  received_at timestamptz not null default now(),
  -- La clave incluye al usuario: un id repetido en otra cuenta no choca ni bloquea su sync.
  primary key (user_id, id)
);

comment on table public.progress_events is 'Copia en el servidor del registro de eventos de cada usuario. Solo crece.';

-- Crea el perfil al crear la cuenta.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
