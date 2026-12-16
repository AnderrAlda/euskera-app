-- Suscripción premium (roadmap P66, ADR 0002). Una fila por usuario con el estado que manda RevenueCat por webhook.
-- La escribe solo la función edge `revenuecat` (service_role) con `apply_subscription`; el usuario solo lee la suya.
create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null check (plan in ('premium', 'premium_ia')),
  expires_at timestamptz, -- null = no caduca
  trial boolean not null default false,
  will_renew boolean not null default false,
  family boolean not null default false,
  event_at timestamptz not null, -- instante del último evento aplicado
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;
create policy "subscriptions: ver la mía" on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;

-- Aplica un evento solo si es más reciente que el guardado: los webhooks se reintentan y pueden llegar desordenados.
-- Si el usuario ya no existe (cuenta borrada), no hace nada. Devuelve si cambió la fila.
create function public.apply_subscription(
  p_user uuid, p_plan text, p_expires_at timestamptz, p_trial boolean, p_will_renew boolean, p_family boolean, p_event_at timestamptz
)
returns boolean
language sql
set search_path = ''
as $$
  with changed as (
    insert into public.subscriptions as s (user_id, plan, expires_at, trial, will_renew, family, event_at)
    select p_user, p_plan, p_expires_at, p_trial, p_will_renew, p_family, p_event_at
    where exists (select 1 from public.profiles p where p.id = p_user) -- cada usuario tiene perfil (trigger de P12)
    on conflict (user_id) do update
      set plan = excluded.plan, expires_at = excluded.expires_at, trial = excluded.trial,
          will_renew = excluded.will_renew, family = excluded.family, event_at = excluded.event_at, updated_at = now()
      where s.event_at < excluded.event_at
    returning 1
  )
  select exists (select 1 from changed);
$$;

revoke all on function public.apply_subscription(uuid, text, timestamptz, boolean, boolean, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_subscription(uuid, text, timestamptz, boolean, boolean, boolean, timestamptz) to service_role;
