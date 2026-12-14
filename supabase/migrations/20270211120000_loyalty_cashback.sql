-- Cartão fidelidade (chamado "tipo cartão fidelidade", a673e97f). Regras combinadas entre a Lay e o Jota:
--   * 5% de cada compra paga vira saldo (cashback) para a próxima compra, mas só a partir da 2ª compra paga do
--     cliente: a 1ª não gera nada, a 2ª e as seguintes geram.
--   * O saldo de uma compra só é liberado quando acaba a garantia (store_settings.guarantee_days, contada da entrega).
--     Pedido cancelado ou reembolsado nunca deixa saldo.
--   * O saldo liberado vale loyalty_validity_days() (45) dias. O que vence primeiro é gasto primeiro.
--   * Junta com qualquer cupom (inclusive o de afiliado): o cupom desconta primeiro e o saldo abate o que sobrou,
--     sem deixar o pedido abaixo de coupon_min_total_cents() (R$ 5,00).
--   * Vale para quem já comprou: as compras antigas contam para a regra das 2 compras e geram saldo do mesmo jeito.
--     Saldo de compra antiga que já passou dos 45 dias depois da garantia nasce vencido (nada de crédito velho de volta).
--
-- Quem é o cliente: o CPF/CNPJ do checkout (orders.customer_document_hash). Para usar o saldo, o WhatsApp do pedido
-- novo também tem que ser o de uma compra paga daquele CPF: só o CPF de outra pessoa não basta.
--
-- Sem cron e sem tabela de lançamentos: o saldo é calculado na hora a partir dos pedidos (loyalty_wallet). Ganhou =
-- pedidos pagos/entregues não reembolsados; usou = orders.loyalty_credit_cents dos pedidos não cancelados. Pedido que
-- usou saldo e foi cancelado (reserva vencida) devolve o saldo sozinho. O site nunca manda o valor: place_order e
-- place_cart_order calculam e aplicam aqui, e o cliente vê o abatimento na página do pedido.

-- ---------------------------------------------------------------------------
-- 1. Regras (um lugar só para trocar)
-- ---------------------------------------------------------------------------

create or replace function public.loyalty_percent()
returns integer
language sql
immutable
set search_path = ''
as $$ select 5 $$;

-- A partir de qual compra paga o cliente começa a ganhar (a própria compra de número 2 já ganha).
create or replace function public.loyalty_min_purchases()
returns integer
language sql
immutable
set search_path = ''
as $$ select 2 $$;

-- Dias que o saldo vale depois de liberado (fim da garantia).
create or replace function public.loyalty_validity_days()
returns integer
language sql
immutable
set search_path = ''
as $$ select 45 $$;

revoke all on function public.loyalty_percent() from public, anon, authenticated;
revoke all on function public.loyalty_min_purchases() from public, anon, authenticated;
revoke all on function public.loyalty_validity_days() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Saldo usado em cada pedido
-- ---------------------------------------------------------------------------

-- Como discount_cents: total_cents já vem com o saldo abatido. No carrinho, o saldo é repartido pelas contas.
alter table public.orders
  add column if not exists loyalty_credit_cents integer not null default 0 check (loyalty_credit_cents >= 0);

create index if not exists orders_loyalty_credit_idx on public.orders (customer_document_hash) where loyalty_credit_cents > 0;

-- ---------------------------------------------------------------------------
-- 3. Saldo ganho: um lote por pedido que gera cashback
-- ---------------------------------------------------------------------------

/**
 * Compra = carrinho inteiro (ou a conta sozinha). Só compras pagas ou entregues e não reembolsadas contam, na ordem
 * em que foram feitas. Cada pedido de uma compra de número >= loyalty_min_purchases() gera loyalty_percent() do que o
 * cliente pagou nele (total_cents, já sem cupom e sem saldo). released_at nulo = pago e ainda não entregue.
 */
create or replace function public.loyalty_lots(p_document_hash text)
returns table (order_id uuid, order_code text, credit_cents integer, released_at timestamptz, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with purchases as (
    select
      o.id, o.code, o.status, o.total_cents, coalesce(o.delivered_at, o.created_at) as delivered_at,
      coalesce(o.cart_code, o.code) as purchase,
      min(o.created_at) over (partition by coalesce(o.cart_code, o.code)) as purchase_at
    from public.orders o
    where p_document_hash is not null
      and o.customer_document_hash = p_document_hash
      and o.status in ('paid', 'delivered')
      and o.refunded_at is null
  ),
  ranked as (
    select p.*, dense_rank() over (order by p.purchase_at, p.purchase) as purchase_number from purchases p
  ),
  lots as (
    select
      r.id, r.code,
      floor(r.total_cents * public.loyalty_percent() / 100.0)::integer as credit,
      case when r.status = 'delivered' then r.delivered_at + make_interval(days => s.guarantee_days) end as released
    from ranked r cross join public.store_settings s
    where r.purchase_number >= public.loyalty_min_purchases()
  )
  select l.id, l.code, l.credit, l.released, l.released + make_interval(days => public.loyalty_validity_days())
  from lots l
  where l.credit > 0;
$$;

revoke all on function public.loyalty_lots(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Carteira: quanto está disponível agora
-- ---------------------------------------------------------------------------

/**
 * Cada uso (pedido não cancelado com loyalty_credit_cents) gasta os lotes já liberados e ainda válidos na hora do
 * pedido, o que vence primeiro antes. O que sobra de cada lote está disponível até vencer; depois, vencido.
 * pending_cents = ganho que ainda espera o fim da garantia (ou a entrega).
 */
create or replace function public.loyalty_wallet(p_document_hash text)
returns table (
  available_cents integer,
  pending_cents integer,
  used_cents integer,
  expired_cents integer,
  next_release_at timestamptz,
  next_expiry_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  lot_release timestamptz[] := '{}';
  lot_expire timestamptz[] := '{}';
  lot_left integer[] := '{}';
  lot record;
  spent record;
  need integer;
  take integer;
  i integer;
  lot_count integer;
  checked_at timestamptz := now();
begin
  available_cents := 0;
  pending_cents := 0;
  used_cents := 0;
  expired_cents := 0;
  if p_document_hash is null then
    return next;
    return;
  end if;

  for lot in select * from public.loyalty_lots(p_document_hash) l order by l.expires_at nulls last, l.order_code loop
    if lot.released_at is null or lot.released_at > checked_at then
      pending_cents := pending_cents + lot.credit_cents;
      next_release_at := least(next_release_at, lot.released_at);
    else
      lot_release := lot_release || lot.released_at;
      lot_expire := lot_expire || lot.expires_at;
      lot_left := lot_left || lot.credit_cents;
    end if;
  end loop;
  lot_count := coalesce(array_length(lot_left, 1), 0);

  for spent in
    select o.loyalty_credit_cents as amount, o.created_at
    from public.orders o
    where o.customer_document_hash = p_document_hash and o.loyalty_credit_cents > 0 and o.status <> 'canceled'
    order by o.created_at, o.code
  loop
    used_cents := used_cents + spent.amount;
    need := spent.amount;
    for i in 1 .. lot_count loop
      exit when need = 0;
      if lot_left[i] > 0 and lot_release[i] <= spent.created_at and lot_expire[i] > spent.created_at then
        take := least(need, lot_left[i]);
        lot_left[i] := lot_left[i] - take;
        need := need - take;
      end if;
    end loop;
  end loop;

  for i in 1 .. lot_count loop
    if lot_expire[i] <= checked_at then
      expired_cents := expired_cents + lot_left[i];
    elsif lot_left[i] > 0 then
      available_cents := available_cents + lot_left[i];
      next_expiry_at := least(next_expiry_at, lot_expire[i]);
    end if;
  end loop;
  return next;
end;
$$;

revoke all on function public.loyalty_wallet(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Usar o saldo no checkout
-- ---------------------------------------------------------------------------

/**
 * Abate o saldo do cliente no pedido recém-criado (uma conta, ou o carrinho do pedido principal `p_lead_code`) e
 * devolve quanto abateu. Chamada só por place_order e place_cart_order, depois do cupom e antes das cobranças.
 * Nunca deixa o pedido abaixo de coupon_min_total_cents() nem quebra o pagamento dividido: a 2ª parte continua com
 * pelo menos o mínimo, e o saldo que não coube fica para a próxima.
 */
create or replace function public.apply_loyalty_credit(p_lead_code text, p_first_part_cents integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  lead_order public.orders;
  wallet record;
  subtotal integer;
  usable integer;
  remaining integer;
  share integer;
  item record;
  min_total constant integer := public.coupon_min_total_cents();
begin
  select * into lead_order from public.orders where code = p_lead_code;
  if lead_order.id is null or lead_order.customer_document_hash is null then
    return 0;
  end if;

  -- O saldo é do dono: o WhatsApp do pedido tem que ser o de uma compra paga deste CPF.
  if not exists (
    select 1 from public.orders o
    where o.customer_document_hash = lead_order.customer_document_hash
      and o.status in ('paid', 'delivered')
      and o.refunded_at is null
      and public.whatsapp_phone_key(o.customer_whatsapp) = public.whatsapp_phone_key(lead_order.customer_whatsapp)
  ) then
    return 0;
  end if;

  -- Dois checkouts ao mesmo tempo com o mesmo CPF não gastam o mesmo saldo: o segundo espera o primeiro terminar.
  perform pg_advisory_xact_lock(hashtextextended('loyalty:' || lead_order.customer_document_hash, 0));

  select * into wallet from public.loyalty_wallet(lead_order.customer_document_hash);
  if wallet.available_cents <= 0 then
    return 0;
  end if;

  select sum(o.total_cents)::integer into subtotal
    from public.orders o where o.code = p_lead_code or o.cart_code = p_lead_code;
  usable := least(wallet.available_cents, subtotal - min_total);
  if lead_order.payment_method::text in ('two_cards', 'card_pix') then
    usable := least(usable, subtotal - coalesce(p_first_part_cents, subtotal) - min_total);
  end if;
  if usable is null or usable <= 0 then
    return 0;
  end if;

  -- Repartido como o cupom do carrinho: pelo valor de cada conta, o principal fica com o arredondamento.
  remaining := usable;
  for item in
    select o.code, o.total_cents from public.orders o where o.cart_code = p_lead_code and o.code <> p_lead_code
  loop
    share := floor(item.total_cents::numeric * usable / subtotal)::integer;
    update public.orders
      set loyalty_credit_cents = share, total_cents = total_cents - share
      where code = item.code;
    remaining := remaining - share;
  end loop;
  update public.orders
    set loyalty_credit_cents = remaining, total_cents = total_cents - remaining
    where code = p_lead_code;
  return usable;
end;
$$;

revoke all on function public.apply_loyalty_credit(text, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. place_order, place_cart_order e a página do pedido: uma linha a mais no corpo que está no banco
-- ---------------------------------------------------------------------------

-- Mesmo padrão da 20270201120000: troca no corpo que está no banco, para não apagar nada que tenha mudado nele. Se um
-- trecho de referência não aparecer exatamente uma vez, a migration para aqui e nada é aplicado.
do $do$
declare
  patch record;
  body text;
  hits integer;
begin
  for patch in
    select * from (values
      (
        'public.place_order(uuid, text, text, text, text, date, text, text, text, public.payment_method, text, text, text, text, text, text, integer, integer, integer, text)',
        E'  -- A divisão é conferida com o total já gravado (o preço vem da conta, nunca do navegador).\n',
        E'  -- Cashback (20270211120000): o saldo do cliente abate o total antes das cobranças nascerem.\n'
          || E'  if public.apply_loyalty_credit(placed_order.code, p_first_part_cents) > 0 then\n'
          || E'    select * into placed_order from public.orders where id = placed_order.id;\n'
          || E'  end if;\n\n',
        'apply_loyalty_credit',
        true
      ),
      (
        'public.place_cart_order(uuid[], text, text, text, public.payment_method, text, text, text, text, text, text, integer, integer, text)',
        E'  if split and (p_first_part_cents is null or p_first_part_cents < min_part or total - p_first_part_cents < min_part) then\n',
        E'  -- Cashback (20270211120000): o saldo do cliente abate a soma, repartido pelas contas como o cupom.\n'
          || E'  total := total - public.apply_loyalty_credit(lead_code, p_first_part_cents);\n\n',
        'apply_loyalty_credit',
        true
      ),
      (
        'public.public_order_json(public.orders)',
        E'    ''discount_cents'', o.discount_cents,\n',
        E'    ''loyalty_credit_cents'', o.loyalty_credit_cents,\n',
        'o.loyalty_credit_cents',
        false
      ),
      (
        'public.public_order_json(public.orders)',
        E'        ''discount_cents'', c.discount_cents,\n',
        E'        ''loyalty_credit_cents'', c.loyalty_credit_cents,\n',
        'c.loyalty_credit_cents',
        false
      )
    ) as p (signature, anchor, insertion, marker, before_anchor)
  loop
    body := replace(pg_get_functiondef(patch.signature::regprocedure), E'\r\n', E'\n');
    if position(patch.marker in body) > 0 then
      raise notice '% já tem %: nada a fazer.', patch.signature, patch.marker;
      continue;
    end if;
    hits := (length(body) - length(replace(body, patch.anchor, ''))) / length(patch.anchor);
    if hits <> 1 then
      raise exception '% mudou: o trecho de referência aparece % vez(es). Revise antes de aplicar.', patch.signature, hits;
    end if;
    execute replace(
      body,
      patch.anchor,
      case when patch.before_anchor then patch.insertion || patch.anchor else patch.anchor || patch.insertion end
    );
    if position(patch.marker in pg_get_functiondef(patch.signature::regprocedure)) = 0 then
      raise exception '% ficou sem %.', patch.signature, patch.marker;
    end if;
  end loop;
end;
$do$;

-- ---------------------------------------------------------------------------
-- 7. Painel: saldo por cliente (aba Clientes)
-- ---------------------------------------------------------------------------

/**
 * Uma linha por CPF que já tem saldo (disponível, a liberar, usado ou vencido). Sem dado pessoal: o painel liga a
 * linha ao cliente pelos códigos dos pedidos, que ele já lê.
 */
create or replace function public.list_loyalty_wallets()
returns table (
  order_codes text[],
  available_cents integer,
  pending_cents integer,
  used_cents integer,
  expired_cents integer,
  next_release_at timestamptz,
  next_expiry_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public.has_permission('customers') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select c.codes, w.available_cents, w.pending_cents, w.used_cents, w.expired_cents, w.next_release_at, w.next_expiry_at
    from (
      select o.customer_document_hash as hash, array_agg(o.code order by o.created_at) as codes
      from public.orders o
      where o.customer_document_hash is not null
      group by o.customer_document_hash
      having count(*) filter (where o.status in ('paid', 'delivered') and o.refunded_at is null) > 0
    ) c
    cross join lateral public.loyalty_wallet(c.hash) w
    where w.available_cents + w.pending_cents + w.used_cents + w.expired_cents > 0;
end;
$$;

revoke all on function public.list_loyalty_wallets() from public, anon;
grant execute on function public.list_loyalty_wallets() to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Modelo de mensagem "Cashback disponível" (WhatsApp > Mensagens)
-- ---------------------------------------------------------------------------

alter table public.message_templates drop constraint message_templates_key_check;

alter table public.message_templates add constraint message_templates_key_check
  check (key in (
    'order_received', 'payment_confirmed', 'order_delivered', 'crm_follow_up', 'customer_hello', 'account_offer',
    'community_post', 'device_line', 'backup_codes_line', 'loyalty_credit'
  ));

insert into supabase_migrations.schema_migrations (version, name) values ('20270211120000', 'loyalty_cashback') on conflict do nothing;
