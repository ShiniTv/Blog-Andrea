-- Ampliar slots de portadas (galería + escritos) + focus
-- Ejecutar en SQL Editor de Supabase

-- Relajar check de slot para permitir portadas nuevas
alter table public.site_media drop constraint if exists site_media_slot_check;

alter table public.site_media
  add constraint site_media_slot_check
  check (slot in ('home_hero', 'home_feature', 'gallery_hero', 'escritos_hero'));

alter table public.site_media
  add column if not exists focus text;

update public.site_media set focus = 'center' where focus is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'site_media_focus_check'
  ) then
    alter table public.site_media
      add constraint site_media_focus_check
      check (focus in ('center', 'top', 'bottom'));
  end if;
end $$;

insert into public.site_media (slot, title, alt, url, width, height, focus)
values
  (
    'gallery_hero',
    'Galería — Portada',
    'Portada de la galería',
    'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=2400&q=80',
    2400,
    1600,
    'center'
  ),
  (
    'escritos_hero',
    'Escritos — Portada',
    'Portada de escritos',
    'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=2400&q=80',
    2400,
    1600,
    'center'
  )
on conflict (slot) do nothing;
