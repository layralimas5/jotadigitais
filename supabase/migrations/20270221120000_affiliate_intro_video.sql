-- Vídeo explicativo no topo do painel do afiliado (chamado de 17/12).
-- O Jota cola o link (YouTube, Vimeo, Google Drive ou Panda) em Afiliados > Regras e textos.
-- Aplicar ANTES de publicar o site: o painel passa a ler a coluna nova.

alter table public.affiliate_program
  add column intro_video_url text
    check (intro_video_url is null or (char_length(intro_video_url) <= 500 and intro_video_url like 'https://%'));

grant update (intro_video_url) on public.affiliate_program to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270221120000', 'affiliate_intro_video')
on conflict (version) do nothing;
