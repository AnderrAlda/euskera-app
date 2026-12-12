-- Las vidas se recuperan con práctica (#126): el registro admite el evento de fin de una sesión de práctica.
alter table public.progress_events drop constraint progress_events_type_check;
alter table public.progress_events add constraint progress_events_type_check
  check (type in ('lesson_done', 'answer', 'spend', 'report', 'quest_claim', 'placement', 'chest_open', 'reset', 'practice_done'));
