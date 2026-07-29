-- Perfil privado (solo el usuario autenticado)
-- Ejecutar en SQL Editor de Supabase
-- Nada de esto es público: sin políticas anon, bucket no público.

-- 1) Perfil (nombre, bio, avatar)
create table if not exists public.private_profile (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  bio text,
  avatar_path text,
  updated_at timestamptz not null default now()
);

alter table public.private_profile enable row level security;

drop policy if exists "Owner read private_profile" on public.private_profile;
create policy "Owner read private_profile"
  on public.private_profile for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Owner insert private_profile" on public.private_profile;
create policy "Owner insert private_profile"
  on public.private_profile for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Owner update private_profile" on public.private_profile;
create policy "Owner update private_profile"
  on public.private_profile for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner delete private_profile" on public.private_profile;
create policy "Owner delete private_profile"
  on public.private_profile for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2) Media privada (fotos / videos del vault)
create table if not exists public.private_media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text,
  caption text,
  storage_path text not null,
  media_type text not null check (media_type in ('image', 'video')),
  mime_type text,
  bytes integer,
  width integer,
  height integer,
  created_at timestamptz not null default now()
);

create index if not exists private_media_owner_created_idx
  on public.private_media (owner_id, created_at desc);

alter table public.private_media enable row level security;

drop policy if exists "Owner read private_media" on public.private_media;
create policy "Owner read private_media"
  on public.private_media for select
  to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Owner insert private_media" on public.private_media;
create policy "Owner insert private_media"
  on public.private_media for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "Owner update private_media" on public.private_media;
create policy "Owner update private_media"
  on public.private_media for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Owner delete private_media" on public.private_media;
create policy "Owner delete private_media"
  on public.private_media for delete
  to authenticated
  using (auth.uid() = owner_id);

-- 3) Bucket PRIVADO (no público)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vault',
  'vault',
  false,
  104857600,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 4) Storage: solo el dueño, carpeta = auth.uid()
drop policy if exists "Vault owner select" on storage.objects;
create policy "Vault owner select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'vault'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Vault owner insert" on storage.objects;
create policy "Vault owner insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'vault'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Vault owner update" on storage.objects;
create policy "Vault owner update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'vault'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'vault'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Vault owner delete" on storage.objects;
create policy "Vault owner delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'vault'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
