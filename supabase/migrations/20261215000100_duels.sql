-- Duelos (roadmap P52): dos personas responden las mismas preguntas a la vez y ven el avance del otro en tiempo real.
--
-- Quién reta: solo en tu nombre y solo a alguien a quien sigues (como felicitar, P50), con un reto pendiente como mucho
-- por pareja. Las preguntas las pone quien reta (salen del paquete de contenido, que no vive en el servidor: ADR 0003).
-- Quién responde: el retado acepta o rechaza; nadie más cambia el estado. Una vez aceptado, cada uno responde por sí
-- mismo una vez a cada pregunta. Quién ve qué: un duelo y sus respuestas los ven sus dos participantes, nadie más.
-- El servidor corrige (un disparador compara la opción con la clave), así que nadie se apunta un acierto que no es.
-- Límite conocido: la clave va en el duelo, la leen los dos y la escribe quien reta (podría poner una clave falsa);
-- es un juego entre amigos. Contrastar las preguntas con el paquete en el servidor queda para anti-trampas (P55).
-- Tiempo real: las dos tablas están en la publicación supabase_realtime; Realtime aplica estas mismas políticas.

create table public.duels (
  id uuid primary key default gen_random_uuid(),
  challenger uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  opponent uuid not null references public.profiles (id) on delete cascade,
  -- [{ "prompt": texto, "options": [texto, ...], "answer": índice }, ...] (apps/mobile/src/social/duel/questions.ts)
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 10),
  status text not null default 'pending' check (status in ('pending', 'active', 'declined')),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  check (challenger <> opponent)
);

comment on table public.duels is 'Duelos entre dos personas. Los ven sus participantes; reta quien sigue al otro y solo el retado acepta o rechaza.';

create index duels_challenger on public.duels (challenger, created_at desc);
create index duels_opponent on public.duels (opponent, created_at desc);
create unique index duels_one_pending on public.duels (challenger, opponent) where status = 'pending';

create table public.duel_answers (
  duel uuid not null references public.duels (id) on delete cascade,
  player uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  q int not null check (q between 0 and 9),
  choice int not null check (choice between 0 and 9),
  correct boolean not null default false,
  ms int not null check (ms between 0 and 600000),
  created_at timestamptz not null default now(),
  primary key (duel, player, q)
);

comment on table public.duel_answers is 'Respuestas de un duelo, una por persona y pregunta. Las corrige el servidor; las ven los dos participantes.';

-- Las preguntas deben ser utilizables: textos cortos, de 2 a 6 opciones de texto y una clave dentro de ellas.
create function public.duel_questions_ok(qs jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(bool_and(coalesce(
    jsonb_typeof(x -> 'prompt') = 'string'
    and jsonb_typeof(x -> 'options') = 'array'
    and length(x ->> 'prompt') between 1 and 200
    and jsonb_array_length(x -> 'options') between 2 and 6
    and (select bool_and(jsonb_typeof(o) = 'string' and length(o #>> '{}') between 1 and 200) from jsonb_array_elements(x -> 'options') o)
    and jsonb_typeof(x -> 'answer') = 'number'
    and (x ->> 'answer')::numeric in (0, 1, 2, 3, 4, 5)
    and (x ->> 'answer')::int < jsonb_array_length(x -> 'options'),
  false)), false)
  from jsonb_array_elements(qs) x
$$;
alter table public.duels add constraint duels_questions_ok check (public.duel_questions_ok(questions));

-- Aceptar fija la hora de inicio; no hay vuelta atrás ni otros cambios.
create function public.duels_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status <> 'pending' or new.status not in ('active', 'declined') then
    raise exception 'el duelo ya está respondido' using errcode = '42501';
  end if;
  if new.challenger <> old.challenger or new.opponent <> old.opponent or new.questions <> old.questions
     or new.created_at <> old.created_at then
    raise exception 'solo cambia el estado' using errcode = '42501';
  end if;
  new.started_at := case when new.status = 'active' then now() end;
  return new;
end $$;
create trigger duels_before_update before update on public.duels for each row execute function public.duels_before_update();

-- El servidor corrige: la respuesta vale lo que diga la clave, diga lo que diga el cliente.
create function public.duel_answers_grade() returns trigger
language plpgsql set search_path = '' as $$
declare qs jsonb; k int;
begin
  -- Con los permisos de quien responde: si no ve el duelo, no responde en él.
  select d.questions into qs from public.duels d where d.id = new.duel;
  if not found then raise exception 'no puedes responder en ese duelo' using errcode = '42501'; end if;
  k := (qs -> new.q ->> 'answer')::int;
  if k is null then raise exception 'no hay pregunta %', new.q using errcode = '22023'; end if;
  new.correct := new.choice = k;
  new.created_at := now();
  return new;
end $$;
create trigger duel_answers_grade before insert on public.duel_answers for each row execute function public.duel_answers_grade();

alter table public.duels enable row level security;
alter table public.duel_answers enable row level security;
grant select on public.duels, public.duel_answers to authenticated;
grant insert (id, opponent, questions) on public.duels to authenticated;
grant update (status) on public.duels to authenticated;
grant insert (duel, q, choice, ms) on public.duel_answers to authenticated;

create policy "duelos: ver los míos" on public.duels
  for select to authenticated
  using (challenger = (select auth.uid()) or opponent = (select auth.uid()));

create policy "retar: a quien sigo" on public.duels
  for insert to authenticated
  with check (
    challenger = (select auth.uid())
    and status = 'pending'
    and exists (select 1 from public.follows f where f.follower = (select auth.uid()) and f.followee = opponent)
  );

create policy "responder a un reto: el retado" on public.duels
  for update to authenticated
  using (opponent = (select auth.uid()) and status = 'pending')
  with check (opponent = (select auth.uid()));

create policy "respuestas: las ven los dos" on public.duel_answers
  for select to authenticated
  using (exists (
    select 1 from public.duels d
    where d.id = duel and (d.challenger = (select auth.uid()) or d.opponent = (select auth.uid()))
  ));

create policy "responder: en mi nombre, en un duelo aceptado mío" on public.duel_answers
  for insert to authenticated
  with check (
    player = (select auth.uid())
    and exists (
      select 1 from public.duels d
      where d.id = duel and d.status = 'active' and (select auth.uid()) in (d.challenger, d.opponent)
    )
  );

-- Tiempo real (Supabase Realtime, postgres_changes). La publicación la crea la imagen de Supabase.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.duels, public.duel_answers;
  end if;
end $$;
