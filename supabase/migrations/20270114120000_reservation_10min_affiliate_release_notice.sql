-- Chamados de 04/12.
--
-- A. "Não está cancelando sozinho em 10 minutos": a reserva era de 15 minutos (Pix) e quem abria a tela do
--    cartão ganhava 30 minutos a partir dali (na remessa de 04/12 houve pedido segurando conta por 45).
--    Agora: 10 minutos para todo pedido. Quem abre o cartão já perto do fim ganha no máximo 5 minutos a
--    partir dali, para não perder a conta com o cartão digitado. Pagamento que cai depois do cancelamento
--    segue coberto pela migration 20270104120000_late_payment_guard (volta a valer ou vira "estornar").
--
-- B. "Pagamento do afiliado só depois de 7 dias": a comissão já só libera depois da garantia (7 dias da
--    entrega). Faltava avisar o Jota: agora, quando comissões liberam, sai um aviso no sininho (e no push)
--    com quem está pronto para receber e quanto.

-- ---------------------------------------------------------------------------
-- A. Reserva de 10 minutos
-- ---------------------------------------------------------------------------

create or replace function public.checkout_hold_minutes()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 10;
$$;

revoke all on function public.checkout_hold_minutes() from public, anon, authenticated;

create or replace function public.checkout_card_hold_minutes()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 5;
$$;

revoke all on function public.checkout_card_hold_minutes() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- B. Aviso de comissão liberada
-- ---------------------------------------------------------------------------

alter table public.affiliate_commissions add column release_notified_at timestamptz;

comment on column public.affiliate_commissions.release_notified_at is
  'Quando o Jota foi avisado de que a comissão saiu da garantia e já pode ser paga.';

create index affiliate_commissions_release_unnotified_idx
  on public.affiliate_commissions (release_at)
  where status = 'pending' and release_notified_at is null;

/** Junta as comissões que saíram da garantia desde o último aviso e avisa o Jota de uma vez. Devolve quantas. */
create or replace function public.notify_released_affiliate_commissions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  released_ids uuid[];
  people integer;
  summary text;
begin
  select coalesce(array_agg(c.id), '{}') into released_ids
  from public.affiliate_commissions c
  where c.status = 'pending'
    and c.release_at <= now()
    and c.release_notified_at is null;

  if cardinality(released_ids) = 0 then
    return 0;
  end if;

  select count(*), string_agg(line, ' · ' order by total desc)
    into people, summary
  from (
    select a.name || ': ' || public.format_brl(sum(c.amount_cents)::integer)
             || ' (' || count(*) || case when count(*) = 1 then ' venda)' else ' vendas)' end as line,
           sum(c.amount_cents) as total
    from public.affiliate_commissions c
    join public.affiliates a on a.id = c.affiliate_id
    where c.id = any (released_ids)
    group by a.id, a.name
  ) per_affiliate;

  update public.affiliate_commissions set release_notified_at = now() where id = any (released_ids);

  insert into public.notifications (kind, title, body, link)
  values (
    'news',
    case when people = 1 then 'Comissão liberada: já pode pagar' else 'Comissões liberadas: já pode pagar' end,
    left('Saíram da garantia: ' || summary, 500),
    '/admin/parceiros?aba=pagamentos'
  );
  return cardinality(released_ids);
end;
$$;

revoke all on function public.notify_released_affiliate_commissions() from public, anon, authenticated;

-- De hora em hora, das 8h às 20h de Brasília (11h às 23h UTC): o que liberar de madrugada chega às 8h.
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('afiliados-comissao-liberada', '0 11-23 * * *', 'select public.notify_released_affiliate_commissions()');
  end if;
end;
$do$;
