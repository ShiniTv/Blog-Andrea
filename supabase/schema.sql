-- Esquema inicial según Especificación Técnica (Posts + Photography)
-- Ejecutar en el SQL Editor de Supabase.

create extension if not exists "pgcrypto";

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  content text,
  excerpt text,
  status text not null default 'published'
    check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  mood text
);

create table if not exists public.photography (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.posts (id) on delete set null,
  title text,
  url_high_res text not null,
  url_thumbnail text not null,
  aperture text,
  shutter_speed text,
  iso text,
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists photography_featured_idx
  on public.photography (is_featured desc, created_at desc);

create index if not exists photography_post_id_idx
  on public.photography (post_id);

-- Lectura pública del portafolio (anon key)
alter table public.posts enable row level security;
alter table public.photography enable row level security;

create policy "Public read published posts"
  on public.posts
  for select
  to anon
  using (status = 'published');

create policy "Auth read all posts"
  on public.posts
  for select
  to authenticated
  using (true);

create policy "Public read photography"
  on public.photography
  for select
  to anon, authenticated
  using (true);

-- Seed opcional (ejecutar una sola vez)
insert into public.photography (
  title, url_high_res, url_thumbnail, aperture, shutter_speed, iso, is_featured
) values
  (
    'Silueta al atardecer',
    'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=2800&q=90',
    'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1200&q=80',
    'f/2.8', '1/200', 'ISO 200', true
  ),
  (
    'Colinas entre niebla',
    'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=2800&q=90',
    'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80',
    'f/5.6', '1/60', 'ISO 400', false
  ),
  (
    'Camino entre árboles',
    'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=2800&q=90',
    'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80',
    'f/4', '1/125', 'ISO 100', false
  ),
  (
    'Valle al amanecer',
    'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=2800&q=90',
    'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1200&q=80',
    'f/8', '1/250', 'ISO 100', true
  );
