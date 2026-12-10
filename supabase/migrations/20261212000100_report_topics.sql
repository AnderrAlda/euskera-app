-- Centro de ayuda (roadmap P82). El formulario de contacto de la app manda un evento `report` con `topic` y sin
-- `exercise` (packages/core: supportEvent); llega por la misma vía que los reportes de ejercicios (P47).
-- Los de la lección no traen `topic`: son fallos de contenido.

alter table public.reports
  add column topic text not null default 'contenido'
    check (topic in ('contenido', 'app', 'cuenta', 'idea', 'otro'));

comment on column public.reports.topic is 'De qué trata: contenido (fallos del curso), app, cuenta, idea u otro. REPORT_TOPICS de packages/core.';

create index reports_pending_topic on public.reports (topic, received_at) where status = 'nuevo';

create or replace function public.copy_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ex jsonb := new.body -> 'exercise';
  t text := new.body ->> 'topic';
begin
  insert into public.reports (user_id, event_id, pack_version, lesson, exercise_index, text, reported_at, topic)
  values (
    new.user_id,
    new.id,
    case when jsonb_typeof(ex -> 'version') = 'string' then left(ex ->> 'version', 100) end,
    case when jsonb_typeof(ex -> 'lesson') = 'string' then left(ex ->> 'lesson', 100) end,
    case when jsonb_typeof(ex -> 'index') = 'number' and ex ->> 'index' ~ '^[0-9]{1,9}$' then (ex ->> 'index')::int end,
    -- REPORT_MAX de packages/core: el cliente ya recorta, pero el evento puede llegar a mano.
    left(coalesce(new.body ->> 'text', ''), 500),
    new.at,
    -- Sin tema, un fallo de contenido (la lección); un tema desconocido (app más nueva o a mano) no bloquea: «otro».
    case
      when t is null then 'contenido'
      when t in ('contenido', 'app', 'cuenta', 'idea', 'otro') then t
      else 'otro'
    end
  )
  on conflict (user_id, event_id) do nothing;
  return null;
end;
$$;

revoke all on function public.copy_report() from public, anon, authenticated;
