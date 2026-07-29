-- Recuperación de cuenta por acertijo (sin email)
-- Ejecutar en SQL Editor de Supabase

create table if not exists public.account_recovery (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  challenge_type text not null default 'riddle'
    check (challenge_type in ('riddle', 'lyric', 'pin', 'photo', 'photo_pick', 'audio')),
  -- Pregunta / pista visible en el login (nunca la respuesta)
  prompt text not null default '',
  -- SHA-256(salt + respuesta normalizada). Nunca texto plano.
  answer_hash text,
  salt text,
  -- Rutas en bucket vault (hint foto/audio o rejilla)
  media_paths text[] not null default '{}',
  fail_count integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Si la tabla ya existía sin 'audio', actualiza el check:
alter table public.account_recovery drop constraint if exists account_recovery_challenge_type_check;
alter table public.account_recovery add constraint account_recovery_challenge_type_check
  check (challenge_type in ('riddle', 'lyric', 'pin', 'photo', 'photo_pick', 'audio'));

alter table public.account_recovery enable row level security;

drop policy if exists "Owner read account_recovery" on public.account_recovery;
create policy "Owner read account_recovery"
  on public.account_recovery for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Owner insert account_recovery" on public.account_recovery;
create policy "Owner insert account_recovery"
  on public.account_recovery for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Owner update account_recovery" on public.account_recovery;
create policy "Owner update account_recovery"
  on public.account_recovery for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner delete account_recovery" on public.account_recovery;
create policy "Owner delete account_recovery"
  on public.account_recovery for delete
  to authenticated
  using (auth.uid() = user_id);

-- Permitir audio en el bucket vault (clips de recuperación)
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
  'audio/aac',
  'audio/x-m4a'
]
where id = 'vault';

comment on table public.account_recovery is
  'Acertijo personal para recuperar contraseña. La respuesta solo se guarda hasheada. Lectura pública del reto vía API con service role.';
