-- Reportes de ejercicios (roadmap P47, docs/reportes.md).
-- La app no tiene que hacer nada nuevo: el evento `report` ya sube con la sincronización (P42) a progress_events,
-- y un trigger lo copia aquí, donde los mantenedores lo revisan. Los usuarios no leen ni escriben esta tabla.

create table public.reports (
  user_id uuid not null,
  event_id text not null,
  -- ExerciseRef del evento: versión del paquete, lección («u_a1_01/l1») y posición del ejercicio.
  -- Nulos si el cuerpo no los trae bien: un reporte raro no debe bloquear la sincronización.
  pack_version text,
  lesson text,
  exercise_index int,
  text text not null,
  -- Cuándo lo hizo el usuario (ProgressEvent.at) y cuándo llegó.
  reported_at timestamptz not null,
  received_at timestamptz not null default now(),
  -- Revisión: nuevo → confirmado (con la regla de content/rules/ o el cambio de contenido que lo arregla) o descartado.
  status text not null default 'nuevo' check (status in ('nuevo', 'confirmado', 'descartado')),
  rule text check (rule ~ '^[a-z0-9-]+$'),
  note text,
  primary key (user_id, event_id),
  -- Vive lo que vive su evento: borrar la cuenta (P43) borra también sus reportes.
  foreign key (user_id, event_id) references public.progress_events (user_id, id) on delete cascade
);

comment on table public.reports is 'Reportes de ejercicios llegados de la app, para revisarlos. Solo los leen los mantenedores.';

create index reports_pending on public.reports (received_at) where status = 'nuevo';

alter table public.reports enable row level security;
-- Sin políticas ni permisos para anon y authenticated: solo service_role y el panel de Supabase.
revoke all on public.reports from anon, authenticated;

create function public.copy_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ex jsonb := new.body -> 'exercise';
begin
  insert into public.reports (user_id, event_id, pack_version, lesson, exercise_index, text, reported_at)
  values (
    new.user_id,
    new.id,
    case when jsonb_typeof(ex -> 'version') = 'string' then left(ex ->> 'version', 100) end,
    case when jsonb_typeof(ex -> 'lesson') = 'string' then left(ex ->> 'lesson', 100) end,
    case when jsonb_typeof(ex -> 'index') = 'number' and ex ->> 'index' ~ '^[0-9]{1,9}$' then (ex ->> 'index')::int end,
    -- REPORT_MAX de packages/core: el cliente ya recorta, pero el evento puede llegar a mano.
    left(coalesce(new.body ->> 'text', ''), 500),
    new.at
  )
  on conflict (user_id, event_id) do nothing;
  return null;
end;
$$;

revoke all on function public.copy_report() from public, anon, authenticated;

-- Solo las filas insertadas de verdad: el upsert con ON CONFLICT DO NOTHING de un reenvío no dispara nada.
create trigger on_report_event
  after insert on public.progress_events
  for each row when (new.type = 'report') execute function public.copy_report();
