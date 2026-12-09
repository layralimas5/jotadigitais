-- Elogios da ouvidoria no site (chamado do Jota "Lugar de aparecer os elogios da ouvidoria no site"): o Jota escolhe,
-- no painel, quais elogios aparecem na home. O site mostra só o primeiro nome de quem escreveu, para ninguém
-- achar o cliente pelo sobrenome; sobrenome e WhatsApp nunca saem do banco para o visitante.

-- ---------------------------------------------------------------------------
-- 1. Marca de "no site"
-- ---------------------------------------------------------------------------

alter table public.site_feedback add column published_at timestamptz;

-- Só elogio vai para o site: ideia, problema e reclamação ficam no painel.
alter table public.site_feedback add constraint site_feedback_published_praise_check
  check (published_at is null or kind = 'praise');

create index site_feedback_published_idx on public.site_feedback (published_at desc) where published_at is not null;

-- Mesma regra das outras marcas do painel: quem tem a área Clientes põe e tira do site.
grant update (published_at) on public.site_feedback to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Leitura pelo site
-- ---------------------------------------------------------------------------

/**
 * Elogios que o Jota pôs no site, do mais recente para o mais antigo. Devolve só o primeiro nome (a primeira palavra
 * do nome informado; nulo se a pessoa não deixou nome). A tabela continua fechada para o visitante.
 */
create or replace function public.list_public_praise()
returns table (id uuid, first_name text, message text, published_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    feedback.id,
    nullif(split_part(regexp_replace(btrim(coalesce(feedback.name, '')), '\s+', ' ', 'g'), ' ', 1), ''),
    feedback.message,
    feedback.published_at
  from public.site_feedback as feedback
  where feedback.kind = 'praise' and feedback.published_at is not null
  order by feedback.published_at desc
  limit 30;
$$;

revoke all on function public.list_public_praise() from public;
grant execute on function public.list_public_praise() to anon, authenticated;
