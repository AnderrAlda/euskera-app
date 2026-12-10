-- Felicitar a los amigos (roadmap P50): cuando alguien a quien sigues logra algo, le mandas un gesto de ánimo.
--
-- Qué ve cada uno: una felicitación la ven quien la manda y quien la recibe, nadie más. Sin sesión, nada.
-- Quién puede mandarla: solo en tu nombre, solo a alguien a quien sigues y solo por un logro que está en su perfil
-- público (una racha de las marcadas o una de sus insignias). Una vez por logro: no sirve para mandar spam.
-- El perfil lo declara su dueño (P48), así que esto comprueba que el logro se ve, no que se ganara.
-- Quien la recibe puede quitarla. Seguir no pide permiso (P48): bloquear a alguien llega con P55.

create table public.cheers (
  sender uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  recipient uuid not null references public.profiles (id) on delete cascade,
  gesture text not null check (gesture in ('aupa', 'zorionak', 'txapeldun')),
  -- 'racha:<días>' o 'insignia:<nombre>' (apps/mobile/src/social/cheers.ts).
  occasion text not null check (char_length(occasion) <= 60),
  created_at timestamptz not null default now(),
  primary key (sender, recipient, occasion),
  check (sender <> recipient)
);

comment on table public.cheers is 'Felicitaciones entre amigos. Las ven quien la manda y quien la recibe; solo se felicita a quien se sigue, por un logro de su perfil, una vez.';

create index cheers_recipient on public.cheers (recipient, created_at desc);

alter table public.cheers enable row level security;
grant select, delete on public.cheers to authenticated;
grant insert (recipient, gesture, occasion) on public.cheers to authenticated;

create policy "felicitaciones: ver las mías" on public.cheers
  for select to authenticated
  using (sender = (select auth.uid()) or recipient = (select auth.uid()));

create policy "felicitar: a quien sigo, por un logro suyo" on public.cheers
  for insert to authenticated
  with check (
    sender = (select auth.uid())
    and exists (select 1 from public.follows f where f.follower = (select auth.uid()) and f.followee = recipient)
    and exists (
      select 1 from public.profiles p
      where p.id = recipient
        and case
          when occasion ~ '^racha:(3|7|14|30|50|100|200|365)$' then p.streak >= split_part(occasion, ':', 2)::int
          when left(occasion, 9) = 'insignia:' then substr(occasion, 10) = any (p.badges)
          else false
        end
    )
  );

create policy "quitar una felicitación recibida" on public.cheers
  for delete to authenticated
  using (recipient = (select auth.uid()));
