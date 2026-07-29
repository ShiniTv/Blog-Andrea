-- Políticas de administración (Auth + Storage write)
-- Ejecutar en SQL Editor de Supabase.
-- Luego crea un usuario en Authentication → Users → Add user

-- Escritura autenticada en photography
drop policy if exists "Auth insert photography" on public.photography;
create policy "Auth insert photography"
  on public.photography for insert
  to authenticated
  with check (true);

drop policy if exists "Auth update photography" on public.photography;
create policy "Auth update photography"
  on public.photography for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Auth delete photography" on public.photography;
create policy "Auth delete photography"
  on public.photography for delete
  to authenticated
  using (true);

-- Escritura autenticada en posts
drop policy if exists "Auth insert posts" on public.posts;
create policy "Auth insert posts"
  on public.posts for insert
  to authenticated
  with check (true);

drop policy if exists "Auth update posts" on public.posts;
create policy "Auth update posts"
  on public.posts for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Auth delete posts" on public.posts;
create policy "Auth delete posts"
  on public.posts for delete
  to authenticated
  using (true);

-- Storage: autenticados pueden gestionar el bucket gallery
drop policy if exists "Auth upload gallery" on storage.objects;
create policy "Auth upload gallery"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'gallery');

drop policy if exists "Auth update gallery" on storage.objects;
create policy "Auth update gallery"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'gallery')
  with check (bucket_id = 'gallery');

drop policy if exists "Auth delete gallery" on storage.objects;
create policy "Auth delete gallery"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'gallery');
