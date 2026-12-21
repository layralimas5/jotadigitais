-- Cashback: o cliente escolhe guardar o saldo (chamado a673e97f, Jota respondeu "Sim" em 16/12).
-- No checkout, "Guardar meu saldo para a próxima compra" manda o cabeçalho x-loyalty-keep: 1 junto do place_order ou
-- do place_cart_order (mesmo caminho do x-checkout-holder). Com ele, apply_loyalty_credit não abate nada e o saldo
-- continua na carteira. Sem o cabeçalho, nada muda: o saldo é descontado sozinho, como desde 20270211120000.
-- O site continua sem mostrar o saldo: o Jota quer o valor à vista só quando o cliente tiver login.

/** O checkout pediu para guardar o saldo desta compra. */
create or replace function public.loyalty_keep_requested()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(public.request_header('x-loyalty-keep') = '1', false);
$$;

revoke all on function public.loyalty_keep_requested() from public, anon, authenticated;

/**
 * Abate o saldo do cliente no pedido recém-criado (uma conta, ou o carrinho do pedido principal `p_lead_code`) e
 * devolve quanto abateu. Chamada só por place_order e place_cart_order, depois do cupom e antes das cobranças.
 * Nunca deixa o pedido abaixo de coupon_min_total_cents() nem quebra o pagamento dividido: a 2ª parte continua com
 * pelo menos o mínimo, e o saldo que não coube fica para a próxima. Quem escolheu guardar o saldo não abate nada.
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
  if public.loyalty_keep_requested() then
    return 0;
  end if;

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

insert into supabase_migrations.schema_migrations (version, name)
values ('20270225120000', 'loyalty_keep_choice')
on conflict (version) do nothing;
