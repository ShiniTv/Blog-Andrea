-- Storage + columnas video + políticas de lectura pública
-- Ejecutar en SQL Editor de Supabase (después de schema.sql)

-- 1) Columnas video
alter table public.photography
  add column if not exists media_type text not null default 'image';

alter table public.photography
  drop constraint if exists photography_media_type_check;

alter table public.photography
  add constraint photography_media_type_check
  check (media_type in ('image', 'video'));

alter table public.photography
  add column if not exists url_video text;

alter table public.photography
  add column if not exists duration_seconds double precision;

-- 2) Bucket público para el portafolio
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gallery',
  'gallery',
  true,
  52428800,
  array['image/webp', 'image/avif', 'image/jpeg', 'image/png', 'video/mp4']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 3) Lectura pública del bucket
drop policy if exists "Public read gallery objects" on storage.objects;
create policy "Public read gallery objects"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'gallery');

-- Nota: las subidas las hace el script con service_role (bypass RLS).
-- No abrimos INSERT anónimo al bucket por seguridad.

-- 4) Limpia el seed de Unsplash (opcional, seguro si quieres solo tu lote)
-- delete from public.photography
-- where url_high_res like '%images.unsplash.com%';
