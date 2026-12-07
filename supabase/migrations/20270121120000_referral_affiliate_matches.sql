-- Indicações para conferir (pedido do Jota): no checkout o cliente escreve em "Quem indicou?" o nome do afiliado de
-- mil jeitos ("@thaisfavero", "Thaís", "THAIS FAVORO"). O painel reconhece o nome (src/domain/referral-match.ts, no
-- site, não aqui) e lista as vendas para o Jota aprovar de uma vez. Nada é creditado sozinho: qualquer um digita um
-- nome. Aprovar usa a mesma assign_order_affiliate da ficha do afiliado (comissão "Indicação", regras do afiliado e
-- liberação no fim da garantia).

-- ---------------------------------------------------------------------------
-- 1. "Não é dela/dele": a venda sai da lista e não volta
-- ---------------------------------------------------------------------------

alter table public.orders add column referral_match_dismissed_at timestamptz;

-- ---------------------------------------------------------------------------
-- 2. Vendas candidatas
-- ---------------------------------------------------------------------------

/**
 * Pedidos pagos ou entregues com "quem indicou" preenchido, sem afiliado e sem comissão, que o Jota ainda não
 * descartou. Carrinho entra inteiro ou não entra: nenhum pedido dele pode ter afiliado, comissão, cancelamento,
 * reembolso ou descarte (é o carrinho todo que recebe o afiliado). Quem tem a permissão Parceiros não lê a tabela de
 * pedidos (ela é da permissão Pedidos), por isso a função devolve só as colunas que a tela usa.
 */
create or replace function public.referral_match_candidates()
returns table (
  code text,
  cart_code text,
  created_at timestamptz,
  delivered_at timestamptz,
  status text,
  customer_name text,
  customer_referred_by text,
  account_id uuid,
  account_handle text,
  account_category text,
  account_followers integer,
  total_cents integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('partners') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select o.code, o.cart_code, o.created_at, o.delivered_at, o.status::text, o.customer_name, btrim(o.customer_referred_by),
      o.account_id, o.account_handle, public.account_stock_category(a), a.followers, o.total_cents
    from public.orders o
    left join public.accounts a on a.id = o.account_id
    where o.status in ('paid', 'delivered')
      and nullif(btrim(o.customer_referred_by), '') is not null
      and not exists (
        select 1 from public.orders s
        where (s.code = coalesce(o.cart_code, o.code) or s.cart_code = coalesce(o.cart_code, o.code))
          and (
            s.affiliate_id is not null
            or s.status = 'canceled'
            or s.refunded_at is not null
            or s.referral_match_dismissed_at is not null
            or exists (select 1 from public.affiliate_commissions c where c.order_id = s.id and c.status <> 'canceled')
          )
      )
    order by o.created_at desc;
end;
$$;

revoke all on function public.referral_match_candidates() from public, anon;
grant execute on function public.referral_match_candidates() to authenticated;

/** "Não é dela/dele": descarta o pedido (ou o carrinho todo, pelo código do principal). */
create or replace function public.dismiss_referral_match(p_order_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('partners') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.orders o
    set referral_match_dismissed_at = now()
    where (o.code = p_order_code or o.cart_code = p_order_code) and o.referral_match_dismissed_at is null;
  if not found and not exists (select 1 from public.orders o where o.code = p_order_code or o.cart_code = p_order_code) then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.dismiss_referral_match(text) from public, anon;
grant execute on function public.dismiss_referral_match(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Aprovar várias vendas de um afiliado de uma vez
-- ---------------------------------------------------------------------------

/**
 * "Aprovar selecionadas": chama assign_order_affiliate para cada venda (código de pedido ou do principal do
 * carrinho; pedidos do mesmo carrinho viram uma chamada só, para o carrinho não ser atribuído duas vezes). Venda
 * que mudou desde que a lista abriu (ganhou afiliado, foi cancelada) é pulada e contada em "skipped", sem derrubar
 * as outras. Devolve {"created": comissões criadas, "skipped": vendas puladas}.
 */
create or replace function public.assign_orders_affiliate(p_codes text[], p_affiliate_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  sale text;
  created integer := 0;
  skipped integer := 0;
begin
  if not public.has_permission('partners') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_codes), 0) = 0 or cardinality(p_codes) > 200 then
    raise exception 'invalid' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.affiliates a where a.id = p_affiliate_id and a.status = 'approved') then
    raise exception 'affiliate_not_approved' using errcode = 'P0001';
  end if;

  skipped := (
    select count(*) from unnest(p_codes) as requested (code)
    where not exists (select 1 from public.orders o where o.code = requested.code or o.cart_code = requested.code)
  );

  for sale in
    select distinct coalesce(o.cart_code, o.code)
    from public.orders o
    where o.code = any (p_codes) or o.cart_code = any (p_codes)
  loop
    begin
      created := created + public.assign_order_affiliate(sale, p_affiliate_id);
    exception when sqlstate 'P0001' then
      -- order_has_affiliate / order_canceled: alguém mexeu na venda depois que a lista abriu. As outras seguem.
      skipped := skipped + 1;
    end;
  end loop;
  return jsonb_build_object('created', created, 'skipped', skipped);
end;
$$;

revoke all on function public.assign_orders_affiliate(text[], uuid) from public, anon;
grant execute on function public.assign_orders_affiliate(text[], uuid) to authenticated;
