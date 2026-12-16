-- P42: el servidor guarda todos los tipos de evento del registro y nada más.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values ('a0000000-0000-0000-0000-000000000001', 'ane@test.local');
set local role authenticated;
set local request.jwt.claims = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.progress_events (user_id, id, day, at, type, body) values
       ('a0000000-0000-0000-0000-000000000001', 'r', '2026-12-10', now(), 'report', '{"text": "x"}'),
       ('a0000000-0000-0000-0000-000000000001', 'q', '2026-12-10', now(), 'quest_claim', '{"quest": "q", "coins": 5}'),
       ('a0000000-0000-0000-0000-000000000001', 'p', '2026-12-10', now(), 'placement', '{"cefr": "A2", "unit": "u"}'),
       ('a0000000-0000-0000-0000-000000000001', 'c', '2026-12-10', now(), 'chest_open', '{"chest": "unit:u", "coins": 9}'),
       ('a0000000-0000-0000-0000-000000000001', 'd', '2026-12-10', now(), 'practice_done', '{}'),
       ('a0000000-0000-0000-0000-000000000001', 'o', '2026-12-10', now(), 'outfit', '{"wear": {"head": null, "top": "jertsea", "extra": null}}'),
       ('a0000000-0000-0000-0000-000000000001', 'g', '2026-12-10', now(), 'goal', '{"xp": 20}'),
       ('a0000000-0000-0000-0000-000000000001', 'm', '2026-12-10', now(), 'coin_purchase', '{"pack": "coins_small", "coins": 200, "transaction": "t1"}')
     on conflict (user_id, id) do nothing $$,
  'admite report, quest_claim, placement, chest_open, practice_done, outfit, goal y coin_purchase');
select is((select count(*)::int from public.progress_events), 8, 'quedan los ocho');
select throws_ok(
  $$ insert into public.progress_events (id, day, at, type) values ('z', '2026-12-10', now(), 'inventado') $$,
  '23514', null, 'un tipo desconocido no entra');
reset role;
select has_index('public', 'progress_events', 'progress_events_user_received', 'índice de la bajada incremental');

select * from finish();
rollback;
