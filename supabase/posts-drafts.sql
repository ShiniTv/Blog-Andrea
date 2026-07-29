-- Extensión de escritos: extracto + borradores
-- Ejecutar en SQL Editor de Supabase

alter table public.posts
  add column if not exists excerpt text;

alter table public.posts
  add column if not exists status text;

update public.posts
set status = 'published'
where status is null;

alter table public.posts
  alter column status set default 'published';

alter table public.posts
  alter column status set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'posts_status_check'
  ) then
    alter table public.posts
      add constraint posts_status_check
      check (status in ('draft', 'published'));
  end if;
end $$;

create index if not exists posts_status_created_idx
  on public.posts (status, created_at desc);

-- Lectura pública: solo publicados. Autenticados (admin): todos.
drop policy if exists "Public read posts" on public.posts;
drop policy if exists "Public read published posts" on public.posts;
drop policy if exists "Auth read all posts" on public.posts;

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
