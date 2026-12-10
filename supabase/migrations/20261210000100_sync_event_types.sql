-- Sincronización de eventos (roadmap P42, ADR 0005). El servidor admite todos los tipos de evento del registro
-- (EventBody de packages/core) y la bajada incremental por received_at tiene su índice.

alter table public.progress_events drop constraint progress_events_type_check;
alter table public.progress_events add constraint progress_events_type_check
  check (type in ('lesson_done', 'answer', 'spend', 'report', 'quest_claim', 'placement', 'chest_open'));

-- El cliente baja «lo recibido desde la última vez» (menos un margen), por páginas en orden (received_at, id).
create index progress_events_user_received on public.progress_events (user_id, received_at, id);
