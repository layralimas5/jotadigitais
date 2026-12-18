-- Pix provisório pela InfinitePay (chamado b7e6d964, 18/12): o C6 bloqueou a chave Pix, então o Jota escolhe em
-- Site > Contato quem recebe o Pix. Com 'infinitepay', a parte Pix do pedido abre o checkout da InfinitePay
-- (o cliente paga com Pix lá) e confirma sozinha pelo mesmo caminho do cartão.
-- Aplicar ANTES de publicar o site: o checkout e o painel passam a ler a coluna nova.

alter table public.store_settings
  add column pix_provider text not null default 'c6'
    check (pix_provider in ('c6', 'infinitepay'));

-- Parte Pix só é confirmada pela InfinitePay com a opção ligada: com o C6, quem confirma o Pix é o C6 ou o Jota.
create or replace function public.pix_via_infinitepay()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.pix_provider = 'infinitepay' from public.store_settings s where s.id), false);
$$;
revoke all on function public.pix_via_infinitepay() from public, anon, authenticated;
grant execute on function public.pix_via_infinitepay() to service_role;

create or replace function public.confirm_card_payment(
  p_payment_id uuid,
  p_transaction_nsu text,
  p_slug text,
  p_paid_amount_cents integer,
  p_installments integer,
  p_receipt_url text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  part public.order_payments;
begin
  select * into part from public.order_payments where id = p_payment_id for update;
  if not found then
    return false;
  end if;
  -- Pix já cobrado pela InfinitePay (link criado) confirma mesmo se o Jota voltou para o C6 depois.
  if part.method = 'pix' and part.checkout_url is null and not public.pix_via_infinitepay() then
    return false;
  end if;
  if part.status = 'paid' then
    return true;
  end if;
  if p_paid_amount_cents is null or p_paid_amount_cents < part.amount_cents then
    return false;
  end if;
  update public.order_payments
    set status = 'paid',
        transaction_nsu = p_transaction_nsu,
        provider_slug = p_slug,
        paid_amount_cents = p_paid_amount_cents,
        installments = p_installments,
        receipt_url = case when p_receipt_url ~ '^https://' then left(p_receipt_url, 500) end
    where id = part.id;
  return true;
end;
$$;
revoke all on function public.confirm_card_payment(uuid, text, text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.confirm_card_payment(uuid, text, text, integer, integer, text) to service_role;

create or replace function public.extend_card_hold(p_payment_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  part public.order_payments;
  lead_order public.orders;
  new_expiry timestamptz := now() + make_interval(mins => public.checkout_card_hold_minutes());
begin
  select * into part from public.order_payments where id = p_payment_id;
  if not found or part.status <> 'pending' then
    return null;
  end if;
  if part.method = 'pix' and not public.pix_via_infinitepay() then
    return null;
  end if;

  select * into lead_order from public.orders where id = part.order_id for update;
  if lead_order.status <> 'awaiting_payment' or lead_order.expires_at <= now() then
    return null;
  end if;
  if lead_order.expires_at >= new_expiry then
    return lead_order.expires_at;
  end if;

  update public.orders o
    set expires_at = new_expiry
    where o.status = 'awaiting_payment'
      and (o.id = lead_order.id or (lead_order.cart_code is not null and o.cart_code = lead_order.cart_code));

  update public.accounts a
    set reserved_until = new_expiry
    where a.status = 'reserved'
      and a.id in (
        select o.account_id from public.orders o
        where o.status = 'awaiting_payment'
          and (o.id = lead_order.id or (lead_order.cart_code is not null and o.cart_code = lead_order.cart_code))
      );

  return new_expiry;
end;
$$;
revoke all on function public.extend_card_hold(uuid) from public, anon, authenticated;
grant execute on function public.extend_card_hold(uuid) to service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270222120000', 'pix_via_infinitepay')
on conflict (version) do nothing;
