-- Extiende photography para video (ejecutar en SQL Editor de Supabase)

alter table public.photography
  add column if not exists media_type text not null default 'image'
    check (media_type in ('image', 'video'));

alter table public.photography
  add column if not exists url_video text;

alter table public.photography
  add column if not exists duration_seconds double precision;

comment on column public.photography.media_type is 'image | video';
comment on column public.photography.url_video is 'MP4 optimizado (solo media_type=video)';
comment on column public.photography.url_thumbnail is 'Thumb imagen o poster de video';
comment on column public.photography.url_high_res is 'Imagen full o poster full de video';
