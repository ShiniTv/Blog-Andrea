-- Encuadre de imágenes del inicio (opcional)
-- Ejecutar en SQL Editor de Supabase

alter table public.site_media
  add column if not exists focus text;

update public.site_media
set focus = 'center'
where focus is null;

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
