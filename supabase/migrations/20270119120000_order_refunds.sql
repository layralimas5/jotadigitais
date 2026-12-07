-- Reembolso e devolução de venda (chamado "Reembolso" do Jota): pedido pago ou entregue pode ser reembolsado pelo
-- painel. O valor (total da conta por padrão, editável para reembolso parcial) vira despesa "Reembolsos" no
-- financeiro e, se o Jota quiser, a conta volta para a vitrine.
--
-- Por que o pedido continua "pago"/"entregue": o financeiro soma a receita dos pedidos pagos ou entregues e as
-- despesas lançadas. Se o reembolso também cancelasse o pedido, a receita sumiria E a despesa entraria: o valor
-- seria descontado duas vezes do lucro. Com o status mantido, a venda fica no histórico (cliente, conta, comissão,
-- comprovante) e a despesa de reembolso compensa a receita, inclusive no reembolso parcial.
--
-- Para a venda reembolsada não segurar mais a conta, quem olha "pedido ativo da conta" passa a ignorar pedido com
-- refunded_at: volta da conta no cancelamento de outro pedido, pagamento atrasado, entrega pelo WhatsApp e o
-- contador de contas vendidas do site.

-- ---------------------------------------------------------------------------
-- 1. Dados do reembolso no pedido
-- ---------------------------------------------------------------------------

-- refunded_at já existe (pagamento que caiu em pedido cancelado). Lá o valor é o que o cliente pagou; aqui o Jota diz.
alter table public.orders
  add column if not exists refund_amount_cents integer check (refund_amount_cents is null or refund_amount_cents > 0),
  add column if not exists refund_note text check (refund_note is null or char_length(refund_note) <= 280);

-- ---------------------------------------------------------------------------
-- 2. Categoria "Reembolsos" nas despesas
-- ---------------------------------------------------------------------------

-- Só a função abaixo usa o valor novo, em tempo de execução: pode ser criado na mesma transação.
alter type public.expense_category add value if not exists 'refund';

-- ---------------------------------------------------------------------------
-- 3. Venda reembolsada não segura a conta
-- ---------------------------------------------------------------------------

-- Igual à versão de 20270104120000_late_payment_guard, mais duas regras:
--  * pedido pago ou entregue já reembolsado não muda mais de status. A linha é pulada em silêncio (return null)
--    em vez de dar erro: a entrega pelo WhatsApp marca o carrinho inteiro como entregue de uma vez, e um item
--    reembolsado não pode derrubar a entrega dos outros. O painel nem mostra os botões.
--  * outro pedido pago/entregue só segura a conta se não foi reembolsado.
create or replace function public.sync_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
  other_active boolean;
begin
  if new.status = old.status then
    return new;
  end if;

  if old.refunded_at is not null and old.status in ('paid', 'delivered') then
    return null;
  end if;

  allowed := case old.status
    when 'awaiting_payment' then new.status in ('paid', 'canceled')
    when 'paid' then new.status in ('delivered', 'canceled')
    when 'canceled' then new.status = 'paid' and coalesce(current_setting('jota.late_payment', true), '') = 'on'
    else false
  end;
  if not allowed then
    raise exception 'invalid_transition: % -> %', old.status, new.status using errcode = 'P0001';
  end if;

  if new.status = 'delivered' then
    new.delivered_at := now();
  end if;

  if new.account_id is null then
    return new;
  end if;

  if new.status = 'paid' then
    update public.accounts set status = 'reserved', reserved_until = null where id = new.account_id;
  elsif new.status = 'delivered' then
    update public.accounts set status = 'sold', reserved_until = null where id = new.account_id;
  elsif new.status = 'canceled' then
    select exists (
      select 1 from public.orders o
      where o.account_id = new.account_id
        and o.id <> new.id
        and ((o.status in ('paid', 'delivered') and o.refunded_at is null)
          or (o.status = 'awaiting_payment' and o.expires_at > now()))
    ) into other_active;
    if not other_active then
      update public.accounts set status = 'available', reserved_until = null
        where id = new.account_id and status = 'reserved';
    end if;
  end if;

  return new;
end;
$$;

-- Igual à versão de 20270104120000_late_payment_guard; só a venda reembolsada deixa de contar como dona da conta.
create or replace function public.handle_late_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  late_order public.orders;
  account_free boolean;
  paid_label text;
begin
  select * into late_order from public.orders where id = new.order_id for update;
  if not found or late_order.status <> 'canceled' then
    return null;
  end if;

  paid_label := 'R$ ' || replace(to_char(coalesce(new.paid_amount_cents, new.amount_cents) / 100.0, 'FM999999990.00'), '.', ',')
    || case when new.method = 'card' then ' no cartão' else ' no Pix' end;

  -- Carrinho e pagamento dividido com parte em aberto ficam para o Jota decidir.
  account_free := late_order.cart_code is null
    and late_order.account_id is not null
    and not exists (select 1 from public.order_payments p where p.order_id = late_order.id and p.status <> 'paid')
    and exists (select 1 from public.accounts a where a.id = late_order.account_id and a.status = 'available')
    and not exists (
      select 1 from public.orders o
      where o.account_id = late_order.account_id
        and o.id <> late_order.id
        and ((o.status in ('paid', 'delivered') and o.refunded_at is null)
          or (o.status = 'awaiting_payment' and o.expires_at > now() - make_interval(mins => public.checkout_grace_minutes())))
    );

  if account_free then
    perform set_config('jota.late_payment', 'on', true);
    update public.orders set status = 'paid' where id = late_order.id;
    perform set_config('jota.late_payment', 'off', true);
    update public.affiliate_commissions
      set status = 'pending', canceled_reason = null
      where order_id = late_order.id and status = 'canceled' and canceled_reason = 'order_canceled';
    insert into public.notifications (kind, title, body, link)
    values (
      'payment',
      'Pagamento atrasado confirmado ' || late_order.code,
      late_order.customer_name || ' pagou ' || paid_label || ' depois que a reserva venceu. A conta '
        || late_order.account_handle || ' ainda estava livre e ficou com ela. Falta entregar.',
      '/admin/pedidos'
    );
  else
    insert into public.notifications (kind, title, body, link)
    values (
      'payment',
      'Pago sem conta: estornar ' || late_order.code,
      late_order.customer_name || ' pagou ' || paid_label || ' depois que o pedido foi cancelado, e a conta '
        || late_order.account_handle || ' não está mais livre. Estorne ou ofereça outra conta.',
      '/admin/pedidos'
    );
  end if;
  return null;
end;
$$;

revoke all on function public.handle_late_payment() from public, anon, authenticated;

-- Igual à versão de 20261213120000_whatsapp_delivery; conta reembolsada não vai na mensagem de acesso do carrinho.
create or replace function public.whatsapp_delivery_items(p_order_id uuid)
returns table (
  order_id uuid,
  code text,
  cart_code text,
  customer_name text,
  customer_whatsapp text,
  account_handle text,
  account_platform public.platform,
  total_cents integer,
  email text,
  email_password text,
  profile_username text,
  profile_password text
)
language sql
stable
security definer
set search_path = ''
as $$
  with target as (select o.id, o.cart_code from public.orders o where o.id = p_order_id)
  select
    o.id,
    o.code,
    o.cart_code,
    o.customer_name,
    o.customer_whatsapp,
    o.account_handle,
    o.account_platform,
    o.total_cents,
    e.email,
    public.decrypt_pii(e.password_encrypted),
    p.username,
    public.decrypt_pii(p.password_encrypted)
  from public.orders o
  join target t on o.id = t.id or (t.cart_code is not null and o.cart_code = t.cart_code)
  left join lateral (
    select ea.email, ea.password_encrypted
    from public.email_accounts ea
    where ea.account_id = o.account_id
    order by ea.updated_at desc
    limit 1
  ) e on true
  left join public.account_profile_logins p on p.account_id = o.account_id
  where o.status in ('paid', 'delivered') and o.refunded_at is null
  order by o.total_cents desc, o.code;
$$;

revoke all on function public.whatsapp_delivery_items(uuid) from public, anon, authenticated;
grant execute on function public.whatsapp_delivery_items(uuid) to service_role;

-- Igual à versão de 20261227120000_sold_counter; venda desfeita não conta (e a conta que voltou não conta duas vezes).
create or replace function public.sold_accounts_total()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.sold_base + (
        select count(*)::integer
        from public.orders o
        where o.status in ('paid', 'delivered')
          and o.refunded_at is null
          and o.account_id is not null
          and o.created_at >= s.sold_base_at
      )
     from public.store_settings s
     limit 1),
    0
  );
$$;

revoke all on function public.sold_accounts_total() from public;
grant execute on function public.sold_accounts_total() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. "Reembolsar" no painel
-- ---------------------------------------------------------------------------

/**
 * Reembolso de um pedido pago ou entregue, uma conta por vez. Mesma permissão das outras ações de pedido
 * ('orders'): a despesa é efeito do reembolso, então quem não vê o financeiro também consegue registrar.
 *
 * Valor: até o total da conta. Fora de carrinho, pode chegar ao que o cliente pagou de fato (juros do cartão).
 * No carrinho as cobranças ficam no pedido principal e somam todas as contas, então o teto é o total desta conta.
 *
 * `p_restock`: a conta volta para "disponível", a menos que outro pedido ativo (não reembolsado) esteja com ela.
 * Devolve se a conta voltou para a vitrine. Erros: forbidden, order_not_found, refund_not_allowed,
 * invalid_amount, invalid_note.
 */
create or replace function public.refund_order(p_code text, p_amount_cents integer, p_restock boolean, p_note text)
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
    set refunded_at = now(), refund_amount_cents = p_amount_cents, refund_note = clean_note
    where id = target.id;

  insert into public.expenses (description, category, amount_cents, spent_on, supplier, account_id, notes)
  values (
    'Reembolso do pedido ' || target.code,
    'refund',
    p_amount_cents,
    (now() at time zone 'America/Sao_Paulo')::date,
    nullif(left(btrim(target.customer_name), 80), ''),
    target.account_id,
    clean_note
  );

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

revoke all on function public.refund_order(text, integer, boolean, text) from public, anon;
grant execute on function public.refund_order(text, integer, boolean, text) to authenticated;
