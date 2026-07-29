-- Media del inicio (slots fijos) + políticas
-- Ejecutar en SQL Editor de Supabase

create table if not exists public.site_media (
  id uuid primary key default gen_random_uuid(),
  slot text not null unique
    check (slot in ('home_hero', 'home_feature', 'gallery_hero', 'escritos_hero')),
  title text,
  alt text,
  url text not null,
  width integer,
  height integer,
  bytes integer,
  focus text default 'center'
    check (focus in ('center', 'top', 'bottom')),
  updated_at timestamptz not null default now()
);

create index if not exists site_media_slot_idx on public.site_media (slot);

alter table public.site_media enable row level security;

drop policy if exists "Public read site_media" on public.site_media;
create policy "Public read site_media"
  on public.site_media for select
  to anon, authenticated
  using (true);

drop policy if exists "Auth insert site_media" on public.site_media;
create policy "Auth insert site_media"
  on public.site_media for insert
  to authenticated
  with check (true);

drop policy if exists "Auth update site_media" on public.site_media;
create policy "Auth update site_media"
  on public.site_media for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Auth delete site_media" on public.site_media;
create policy "Auth delete site_media"
  on public.site_media for delete
  to authenticated
  using (true);

-- Seed opcional con las URLs actuales del inicio (puedes reemplazarlas desde Admin)
insert into public.site_media (slot, title, alt, url, width, height)
values
  (
    'home_hero',
    'Hero principal',
    'Imagen principal del inicio',
    'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=2400&q=80',
    2400,
    1600
  ),
  (
    'home_feature',
    'Sección galería',
    'Imagen de la sección inferior del inicio',
    'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1400&q=80',
    1400,
    1750
  )
on conflict (slot) do nothing;
