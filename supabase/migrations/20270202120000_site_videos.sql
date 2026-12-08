-- Vídeo opcional na tela do celular do topo da página inicial (aba Site do painel).
-- Bucket público próprio: o site lê o vídeo pelo link público, como as imagens do site, mas com limite e tipos de
-- vídeo. O bucket media segue só com imagens de até 3 MB; a capa do vídeo continua indo para ele, como imagem do site.
-- Quem envia, troca e apaga é quem edita o Site (mesma regra dos textos e das imagens do site).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-videos', 'site-videos', true, 20971520, array['video/mp4', 'video/webm'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Visitantes assistem pelo link público do bucket; a leitura abaixo é a do painel (listar, substituir).
create policy "site videos staff read" on storage.objects
  for select to authenticated
  using (bucket_id = 'site-videos' and (select public.has_permission('site')));

create policy "site videos staff upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-videos' and (select public.has_permission('site')));

create policy "site videos staff update" on storage.objects
  for update to authenticated
  using (bucket_id = 'site-videos' and (select public.has_permission('site')))
  with check (bucket_id = 'site-videos' and (select public.has_permission('site')));

create policy "site videos staff delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'site-videos' and (select public.has_permission('site')));
