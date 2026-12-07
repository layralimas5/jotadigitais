-- Ouvidoria do site (chamado do Jota "ideia de implementação"): o visitante manda ideia, problema, elogio ou
-- reclamação pela página /ouvidoria. O Jota lê no painel (Pessoas > Ouvidoria), arquiva o que não serve e manda
-- para a Layra, como chamado, o que quer discutir. Nome e WhatsApp são opcionais: servem só para o Jota responder.

-- ---------------------------------------------------------------------------
-- 1. Mensagens
-- ---------------------------------------------------------------------------

create table public.site_feedback (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('idea', 'problem', 'praise', 'complaint')),
  message text not null check (char_length(message) between 10 and 1000),
  name text check (name is null or char_length(name) between 2 and 80),
  whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9]{10,13}$'),
  status text not null default 'new' check (status in ('new', 'read', 'archived')),
  -- Chamado aberto para a Layra a partir da mensagem. Apagar o chamado não apaga a mensagem.
  ticket_id uuid references public.support_tickets (id) on delete set null,
  created_at timestamptz not null default now()
);

create index site_feedback_created_idx on public.site_feedback (created_at desc);
create index site_feedback_ticket_idx on public.site_feedback (ticket_id) where ticket_id is not null;

alter table public.site_feedback enable row level security;

-- Mesma área da Lista de espera (Clientes): quem tem lê, marca e apaga. Ninguém de fora lê.
create policy "site feedback staff read" on public.site_feedback
  for select to authenticated using ((select public.has_permission('customers')));
create policy "site feedback staff update" on public.site_feedback
  for update to authenticated using ((select public.has_permission('customers'))) with check ((select public.has_permission('customers')));
create policy "site feedback staff delete" on public.site_feedback
  for delete to authenticated using ((select public.has_permission('customers')));

revoke all on public.site_feedback from anon, authenticated;
grant select, delete on public.site_feedback to authenticated;
-- A mensagem fica como o visitante escreveu: o painel só muda a situação e liga o chamado.
grant update (status, ticket_id) on public.site_feedback to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Aviso no sininho do Jota
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('order', 'payment', 'news', 'privacy', 'security', 'support', 'whatsapp', 'feedback'));

alter table public.push_preferences drop constraint if exists push_preferences_kinds_check;
alter table public.push_preferences add constraint push_preferences_kinds_check
  check (kinds <@ array['order', 'payment', 'support', 'security', 'privacy', 'news', 'whatsapp', 'feedback']::text[]);

-- ---------------------------------------------------------------------------
-- 3. Envio pelo site
-- ---------------------------------------------------------------------------

/**
 * Mensagem nova da ouvidoria (anon). As constraints da tabela conferem tipo, tamanho, nome e número. Limite de
 * 5 por hora por IP. O aviso vai só para o Jota (recipient_role admin), com o começo da mensagem.
 */
create or replace function public.submit_site_feedback(p_kind text, p_message text, p_name text, p_whatsapp text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_message text := btrim(coalesce(p_message, ''));
  clean_name text := nullif(btrim(coalesce(p_name, '')), '');
  clean_phone text := nullif(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g'), '');
  kind_label text := case p_kind
    when 'idea' then 'ideia'
    when 'problem' then 'problema no site'
    when 'praise' then 'elogio'
    when 'complaint' then 'reclamação'
  end;
begin
  if not public.rate_limit_allows(public.rate_limit_key('site_feedback', clean_phone), 'a ouvidoria do site', 5, interval '1 hour') then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;

  insert into public.site_feedback (kind, message, name, whatsapp)
  values (p_kind, clean_message, clean_name, clean_phone);

  insert into public.notifications (kind, title, body, link, recipient_role)
  values (
    'feedback',
    'Ouvidoria: ' || coalesce(kind_label, 'mensagem nova'),
    left(clean_message, 200),
    '/admin/ouvidoria',
    'admin'
  );
end;
$$;

revoke all on function public.submit_site_feedback(text, text, text, text) from public;
grant execute on function public.submit_site_feedback(text, text, text, text) to anon, authenticated;
