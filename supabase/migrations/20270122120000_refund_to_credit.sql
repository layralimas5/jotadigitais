-- Reembolso como saldo (chamado do Jota "Cliente comprou uma conta errada e quero deixar como saldo"): no
-- "Reembolsar", em vez de devolver o dinheiro, o valor vira um cupom de valor fixo e uso único para a próxima compra.
--
-- Por que o saldo não entra como despesa: o dinheiro não sai do caixa. A venda reembolsada continua somando receita
-- (como no reembolso em dinheiro) e o desconto do cupom reduz a receita da compra em que ele for usado: o lucro
-- desconta o saldo uma vez só, quando a cliente usa.
--
-- O resto é igual ao reembolso em dinheiro (20270119120000_order_refunds): o pedido ganha refunded_at e o valor, a
-- comissão pendente é cancelada e a conta pode voltar para a vitrine. Essa parte comum sai de refund_order para
-- apply_order_refund, usada pelos dois. orders.refunded_at mantém o sentido: venda desfeita, em dinheiro ou saldo.

-- ---------------------------------------------------------------------------
-- 1. Código do saldo no pedido
-- ---------------------------------------------------------------------------

-- Texto, como orders.coupon_code: o pedido mostra o código sem precisar ligar em coupons.
alter table public.orders
  add column if not exists refund_credit_code text
    check (refund_credit_code is null or refund_credit_code ~ '^[A-Z0-9_-]{3,30}$');

-- ---------------------------------------------------------------------------
-- 2. Parte comum dos dois reembolsos
-- ---------------------------------------------------------------------------

-- Confere permissão, pedido e valor; marca o reembolso; cancela a comissão pendente e devolve a conta se pedido.
-- Retorna se a conta voltou para a vitrine. Só as duas funções de reembolso chamam.
create or replace function public.apply_order_refund(
  p_code text,
  p_amount_cents integer,
  p_restock boolean,
  p_note text,
  p_credit_code text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.orders;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
  paid_cents integer;
  max_cents integer;
  other_active boolean;
begin
  if not public.has_permission('orders') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into target from public.orders where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;
  if target.status not in ('paid', 'delivered') or target.refunded_at is not null then
    raise exception 'refund_not_allowed' using errcode = 'P0001';
  end if;
  if clean_note is not null and char_length(clean_note) > 280 then
    raise exception 'invalid_note' using errcode = 'P0001';
  end if;

  select coalesce(sum(coalesce(p.paid_amount_cents, p.amount_cents)), 0)::integer into paid_cents
    from public.order_payments p where p.order_id = target.id and p.status = 'paid';
  max_cents := case when target.cart_code is null then greatest(target.total_cents, paid_cents) else target.total_cents end;
  if p_amount_cents is null or p_amount_cents < 1 or p_amount_cents > max_cents then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;

  update public.orders
    set refunded_at = now(), refund_amount_cents = p_amount_cents, refund_note = clean_note, refund_credit_code = p_credit_code
    where id = target.id;

  -- Termos do programa: venda reembolsada não gera comissão. Cancela a que ainda não foi paga (a já paga fica
  -- registrada no lote; o Jota acerta com o afiliado).
  update public.affiliate_commissions c
    set status = 'canceled', canceled_reason = 'order_canceled'
    where c.order_id = target.id and c.status = 'pending' and c.payout_id is null;

  if not coalesce(p_restock, false) or target.account_id is null then
    return false;
  end if;

  select exists (
    select 1 from public.orders o
    where o.account_id = target.account_id
      and o.id <> target.id
      and ((o.status in ('paid', 'delivered') and o.refunded_at is null)
        or (o.status = 'awaiting_payment' and o.expires_at > now() - make_interval(mins => public.checkout_grace_minutes())))
  ) into other_active;
  if other_active then
    return false;
  end if;

  update public.accounts set status = 'available', reserved_until = null where id = target.account_id;
  return true;
end;
$$;
revoke all on function public.apply_order_refund(text, integer, boolean, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Reembolso em dinheiro: mesmo comportamento de antes, agora sobre a parte comum
-- ---------------------------------------------------------------------------

create or replace function public.refund_order(p_code text, p_amount_cents integer, p_restock boolean, p_note text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  restocked boolean;
  target public.orders;
begin
  restocked := public.apply_order_refund(p_code, p_amount_cents, p_restock, p_note, null);
  select * into target from public.orders where code = upper(btrim(p_code));

  insert into public.expenses (description, category, amount_cents, spent_on, supplier, account_id, notes)
  values (
    'Reembolso do pedido ' || target.code,
    'refund',
    p_amount_cents,
    (now() at time zone 'America/Sao_Paulo')::date,
    nullif(left(btrim(target.customer_name), 80), ''),
    target.account_id,
    target.refund_note
  );
  return restocked;
end;
$$;
revoke all on function public.refund_order(text, integer, boolean, text) from public, anon;
grant execute on function public.refund_order(text, integer, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Reembolso como saldo
-- ---------------------------------------------------------------------------

-- Cria o cupom de saldo (valor fixo, uso único) e marca o reembolso com o código. Sem despesa (ver o topo).
-- O cupom segue as regras de qualquer cupom fixo: mínimo de R$ 1,00 e o pedido nunca fica abaixo de R$ 5,00.
create or replace function public.refund_order_to_credit(p_code text, p_amount_cents integer, p_restock boolean, p_note text)
returns table (restocked boolean, credit_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.orders;
  new_code text;
  did_restock boolean;
begin
  if not public.has_permission('orders') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_amount_cents is null or p_amount_cents < 100 then
    raise exception 'credit_too_low' using errcode = 'P0001';
  end if;
  select * into target from public.orders where code = upper(btrim(coalesce(p_code, '')));
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  loop
    new_code := 'SALDO-' || upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6));
    exit when not exists (select 1 from public.coupons c where c.code = new_code);
  end loop;

  did_restock := public.apply_order_refund(p_code, p_amount_cents, p_restock, p_note, new_code);

  insert into public.coupons (code, kind, value, max_uses, notes)
  values (
    new_code, 'fixed', p_amount_cents, 1,
    left('Saldo de ' || btrim(target.customer_name) || ' (reembolso do pedido ' || target.code || '). Vale uma compra.', 500)
  );

  return query select did_restock, new_code;
end;
$$;
revoke all on function public.refund_order_to_credit(text, integer, boolean, text) from public, anon;
grant execute on function public.refund_order_to_credit(text, integer, boolean, text) to authenticated;
