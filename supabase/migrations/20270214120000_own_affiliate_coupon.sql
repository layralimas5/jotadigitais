-- Afiliado não usa o próprio cupom (chamado 7a9e485d, 14/12).
-- O cupom de divulgação do afiliado (coupons.affiliate_id) é recusado quando quem compra é o próprio afiliado: mesmo CPF
-- ou mesmo WhatsApp (com ou sem o nono dígito). O pedido inteiro volta atrás e o checkout mostra a recusa no campo do
-- cupom. O código de saldo (coupons.affiliate_balance_of) continua valendo para ele: é o dinheiro dele.
-- A comissão de compra própria, que já era cancelada pelo CPF, passa a ser cancelada também pelo WhatsApp.

create or replace function public.is_affiliate_buyer(p_affiliate public.affiliates, p_document_hash text, p_whatsapp text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (p_affiliate.document_hash is not null and p_affiliate.document_hash = p_document_hash)
    or (
      char_length(regexp_replace(coalesce(p_affiliate.whatsapp, ''), '\D', '', 'g')) >= 10
      and char_length(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g')) >= 10
      and public.whatsapp_phone_key(p_affiliate.whatsapp) = public.whatsapp_phone_key(p_whatsapp)
    ),
    false
  );
$$;

create or replace function public.is_own_affiliate_coupon(p_coupon_id uuid, p_document_hash text, p_whatsapp text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.coupons c join public.affiliates a on a.id = c.affiliate_id
    where c.id = p_coupon_id and public.is_affiliate_buyer(a, p_document_hash, p_whatsapp)
  );
$$;

revoke all on function public.is_affiliate_buyer(public.affiliates, text, text) from public, anon, authenticated;
revoke all on function public.is_own_affiliate_coupon(uuid, text, text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.place_order(p_account_id uuid, p_name text, p_email text, p_whatsapp text, p_document text, p_birth_date date, p_instagram text, p_city text, p_state text, p_payment_method payment_method, p_terms_version text, p_terms_sha256 text, p_privacy_version text, p_privacy_sha256 text, p_source text, p_referred_by text, p_first_part_cents integer, p_hold_minutes integer, p_installments integer, p_coupon_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  placed jsonb;
  placed_order public.orders;
  clean_source public.lead_source;
  clean_referred_by text := nullif(regexp_replace(btrim(coalesce(p_referred_by, '')), '\s+', ' ', 'g'), '');
  min_part constant integer := 500;
  split boolean := p_payment_method::text in ('two_cards', 'card_pix');
  applied record;
begin
  if p_source is null or p_source not in (select unnest(enum_range(null::public.lead_source))::text) then
    raise exception 'invalid_source' using errcode = 'P0001';
  end if;
  clean_source := p_source::public.lead_source;

  if clean_source <> 'referral' then
    clean_referred_by := null;
  elsif clean_referred_by is null or char_length(clean_referred_by) not between 2 and 80 then
    raise exception 'invalid_referred_by' using errcode = 'P0001';
  end if;

  if not split and p_first_part_cents is not null then
    raise exception 'invalid_split' using errcode = 'P0001';
  end if;

  -- Parcelas só no cartão único, de 1 a 12.
  if p_installments is not null and (p_payment_method::text <> 'card' or p_installments not between 1 and 12) then
    raise exception 'invalid_installments' using errcode = 'P0001';
  end if;

  placed := public.place_order(
    p_account_id, p_name, p_email, p_whatsapp, p_document, p_birth_date, p_instagram, p_city, p_state,
    p_payment_method, p_terms_version, p_terms_sha256, p_privacy_version, p_privacy_sha256, p_hold_minutes
  );

  update public.orders
    set customer_source = clean_source, customer_referred_by = clean_referred_by
    where code = placed ->> 'code'
    returning * into placed_order;

  -- Cupom: conferido e travado aqui, com o total que veio do preço da conta.
  if nullif(btrim(coalesce(p_coupon_code, '')), '') is not null then
    select * into applied from public.coupon_discount(p_coupon_code, placed_order.total_cents, true);
    update public.orders
      set coupon_id = applied.coupon_id,
          coupon_code = applied.coupon_code,
          discount_cents = applied.discount_cents,
          total_cents = placed_order.total_cents - applied.discount_cents
      where id = placed_order.id
      returning * into placed_order;
    if public.is_own_affiliate_coupon(applied.coupon_id, placed_order.customer_document_hash, placed_order.customer_whatsapp) then
      raise exception 'coupon_own_affiliate' using errcode = 'P0001';
    end if;
  end if;

  -- Cashback (20270211120000): o saldo do cliente abate o total antes das cobranças nascerem.
  if public.apply_loyalty_credit(placed_order.code, p_first_part_cents) > 0 then
    select * into placed_order from public.orders where id = placed_order.id;
  end if;

  -- A divisão é conferida com o total já gravado (o preço vem da conta, nunca do navegador).
  if split and (
    p_first_part_cents is null
    or p_first_part_cents < min_part
    or placed_order.total_cents - p_first_part_cents < min_part
  ) then
    raise exception 'invalid_split' using errcode = 'P0001';
  end if;

  insert into public.order_payments (order_id, position, method, provider, amount_cents)
  select placed_order.id, part.position, part.method, case part.method when 'card' then 'infinitepay' else 'nubank' end, part.amount
  from (
    values
      (1, case when p_payment_method::text = 'pix' then 'pix' else 'card' end,
          case when split then p_first_part_cents else placed_order.total_cents end),
      (2, case when p_payment_method::text = 'two_cards' then 'card' else 'pix' end,
          placed_order.total_cents - coalesce(p_first_part_cents, 0))
  ) as part (position, method, amount)
  where part.position = 1 or split;

  if p_installments is not null then
    update public.order_payments set requested_installments = p_installments
      where order_id = placed_order.id and method = 'card';
  end if;

  return public.public_order_json(placed_order);
end;
$function$;

CREATE OR REPLACE FUNCTION public.place_cart_order(p_account_ids uuid[], p_name text, p_whatsapp text, p_document text, p_payment_method payment_method, p_terms_version text, p_terms_sha256 text, p_privacy_version text, p_privacy_sha256 text, p_source text, p_referred_by text, p_first_part_cents integer, p_installments integer, p_coupon_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ids uuid[] := public.clean_cart_ids(p_account_ids);
  client_ip text := left(public.request_ip(), 64);
  client_agent text := left(public.request_header('user-agent'), 400);
  open_from_ip integer;
  clean_source public.lead_source;
  clean_referred_by text := nullif(regexp_replace(btrim(coalesce(p_referred_by, '')), '\s+', ' ', 'g'), '');
  min_part constant integer := 500;
  split boolean := p_payment_method::text in ('two_cards', 'card_pix');
  lead_code text;
  lead_order public.orders;
  item record;
  subtotal integer;
  total integer;
  share integer;
  remaining integer;
  applied record;
begin
  if not public.is_current_legal_document('terms', p_terms_version, p_terms_sha256)
     or not public.is_current_legal_document('privacy', p_privacy_version, p_privacy_sha256) then
    raise exception 'outdated_legal_documents' using errcode = 'P0001';
  end if;

  if p_source is null or p_source not in (select unnest(enum_range(null::public.lead_source))::text) then
    raise exception 'invalid_source' using errcode = 'P0001';
  end if;
  clean_source := p_source::public.lead_source;
  if clean_source <> 'referral' then
    clean_referred_by := null;
  elsif clean_referred_by is null or char_length(clean_referred_by) not between 2 and 80 then
    raise exception 'invalid_referred_by' using errcode = 'P0001';
  end if;

  if not split and p_first_part_cents is not null then
    raise exception 'invalid_split' using errcode = 'P0001';
  end if;
  if p_installments is not null and (p_payment_method::text <> 'card' or p_installments not between 1 and 12) then
    raise exception 'invalid_installments' using errcode = 'P0001';
  end if;

  -- Mesmos freios do checkout de uma conta; o carrinho conta como um pedido.
  if client_ip is not null then
    select count(*) into open_from_ip
      from public.orders o join public.consent_records r on r.order_id = o.id and r.document_slug = 'terms'
      where r.ip_address = client_ip and o.status = 'awaiting_payment' and o.expires_at > now();
    if open_from_ip >= 3 then
      raise exception 'too_many_open_orders' using errcode = 'P0001';
    end if;
  end if;
  if not public.rate_limit_allows(public.rate_limit_key('checkout', ''), 'o checkout', 10, interval '1 hour') then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;

  if (select count(*) from public.accounts a where a.id = any(ids)) <> cardinality(ids) then
    raise exception 'account_not_found' using errcode = 'P0001';
  end if;
  -- Trava todas na mesma ordem antes de reservar: dois carrinhos com contas em comum não se travam um ao outro.
  perform 1 from public.accounts a where a.id = any(ids) order by a.id for update;

  -- A conta mais cara é a principal: ela carrega o arredondamento do cupom sem chegar perto de zero.
  for item in select a.id from public.accounts a where a.id = any(ids) order by a.price_cents desc, a.id loop
    if lead_code is null then
      lead_code := public.create_order(
        item.id, p_name, null, p_whatsapp, p_document, null, null, null, null,
        p_payment_method, public.checkout_hold_minutes(), null::text
      ) ->> 'code';
      update public.orders set cart_code = lead_code where code = lead_code;
    else
      perform public.create_order(
        item.id, p_name, null, p_whatsapp, p_document, null, null, null, null,
        p_payment_method, public.checkout_hold_minutes(), lead_code
      );
    end if;
  end loop;

  update public.orders
    set customer_source = clean_source, customer_referred_by = clean_referred_by
    where cart_code = lead_code;

  select sum(o.total_cents)::integer into subtotal from public.orders o where o.cart_code = lead_code;
  total := subtotal;

  -- Cupom: conferido uma vez sobre a soma. O desconto é repartido pelo preço de cada conta (o financeiro fica certo
  -- por conta) e o uso conta uma vez só, no pedido principal.
  if nullif(btrim(coalesce(p_coupon_code, '')), '') is not null then
    select * into applied from public.coupon_discount(p_coupon_code, subtotal, true);
    select * into lead_order from public.orders where code = lead_code;
    if public.is_own_affiliate_coupon(applied.coupon_id, lead_order.customer_document_hash, lead_order.customer_whatsapp) then
      raise exception 'coupon_own_affiliate' using errcode = 'P0001';
    end if;
    remaining := applied.discount_cents;
    for item in select o.code, o.total_cents from public.orders o where o.cart_code = lead_code and o.code <> lead_code loop
      share := floor(item.total_cents::numeric * applied.discount_cents / subtotal)::integer;
      update public.orders
        set coupon_code = applied.coupon_code, discount_cents = share, total_cents = total_cents - share
        where code = item.code;
      remaining := remaining - share;
    end loop;
    update public.orders
      set coupon_id = applied.coupon_id, coupon_code = applied.coupon_code,
          discount_cents = remaining, total_cents = total_cents - remaining
      where code = lead_code;
    total := subtotal - applied.discount_cents;
  end if;

  -- Cashback (20270211120000): o saldo do cliente abate a soma, repartido pelas contas como o cupom.
  total := total - public.apply_loyalty_credit(lead_code, p_first_part_cents);

  if split and (p_first_part_cents is null or p_first_part_cents < min_part or total - p_first_part_cents < min_part) then
    raise exception 'invalid_split' using errcode = 'P0001';
  end if;

  select * into lead_order from public.orders where code = lead_code;

  insert into public.order_payments (order_id, position, method, provider, amount_cents)
  select lead_order.id, part.position, part.method, case part.method when 'card' then 'infinitepay' else 'nubank' end, part.amount
  from (
    values
      (1, case when p_payment_method::text = 'pix' then 'pix' else 'card' end,
          case when split then p_first_part_cents else total end),
      (2, case when p_payment_method::text = 'two_cards' then 'card' else 'pix' end,
          total - coalesce(p_first_part_cents, 0))
  ) as part (position, method, amount)
  where part.position = 1 or split;

  if p_installments is not null then
    update public.order_payments set requested_installments = p_installments
      where order_id = lead_order.id and method = 'card';
  end if;

  insert into public.consent_records (order_id, document_slug, document_version, document_sha256, ip_address, user_agent)
  values
    (lead_order.id, 'terms', p_terms_version, p_terms_sha256, client_ip, client_agent),
    (lead_order.id, 'privacy', p_privacy_version, p_privacy_sha256, client_ip, client_agent);

  return public.public_order_json(lead_order);
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_affiliate_commission(p_order orders, p_affiliate_id uuid, p_via text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  owner public.affiliates;
  account public.accounts;
  amount integer;
  self_purchase boolean;
begin
  select * into owner from public.affiliates a where a.id = p_affiliate_id;
  if owner.id is null or owner.status <> 'approved' then
    return false;
  end if;
  select * into account from public.accounts a where a.id = p_order.account_id;
  if account.id is not null and not account.affiliate_enabled then
    return false;
  end if;
  amount := public.affiliate_amount_for(owner.id, p_order.account_id, p_order.total_cents);
  if amount <= 0 then
    return false;
  end if;
  self_purchase := public.is_affiliate_buyer(owner, p_order.customer_document_hash, p_order.customer_whatsapp);

  insert into public.affiliate_commissions (
    order_id, affiliate_id, via, order_code, account_handle, account_platform, base_cents, amount_cents, status, canceled_reason, release_at
  )
  values (
    p_order.id, owner.id, p_via, p_order.code, p_order.account_handle, p_order.account_platform::text, p_order.total_cents, amount,
    case when self_purchase then 'canceled' else 'pending' end,
    case when self_purchase then 'self_purchase' end,
    case when p_order.status = 'delivered'
      then coalesce(p_order.delivered_at, now()) + make_interval(days => (select s.guarantee_days from public.store_settings s))
    end
  )
  on conflict (order_id) do nothing;
  return found;
end;
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270214120000', 'own_affiliate_coupon')
on conflict (version) do nothing;
