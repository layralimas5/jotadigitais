-- Chamados do Jota de 16/12:
-- 1. "Quem indicou?" do checkout credita o afiliado sozinho quando o nome não deixa dúvida.
-- 2. Mensagem do link de WhatsApp pode levar o primeiro nome do afiliado ({afiliado}).
-- 3. Venda por fora do site e troca da conta de um cliente, cada uma numa operação só.

-- ---------------------------------------------------------------------------
-- 1. Quem indicou
-- ---------------------------------------------------------------------------

/** Sem acento, sem símbolo, minúsculo e sem as palavras em volta do nome ("Grupo da Thaís" vira "thais"). */
create or replace function public.referral_name_words(p_text text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(w.word order by w.position), '{}')
  from regexp_split_to_table(
    regexp_replace(
      translate(lower(normalize(coalesce(p_text, ''), NFKC)), 'áàâãäéèêëíìîïóòôõöúùûüçñ@', 'aaaaaeeeeiiiiooooouuuucn'),
      '[^a-z0-9]+', ' ', 'g'
    ),
    ' '
  ) with ordinality as w (word, position)
  where w.word <> ''
    and w.word <> all (array[
      'a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'na', 'no', 'pela', 'pelo', 'por', 'com', 'via',
      'grupo', 'curso', 'aula', 'aulas', 'mentoria', 'live', 'perfil', 'insta', 'instagram', 'tiktok', 'youtube', 'whatsapp',
      'indicacao', 'indicou', 'amiga', 'amigo', 'minha', 'meu', 'vim', 'codigo', 'cupom', 'link'
    ]);
$$;

/**
 * Afiliado aprovado que o cliente citou, só quando não há dúvida: nome completo (junto ou separado), primeiro e
 * último nome, código atual ou antigo, ou o primeiro nome quando um afiliado só tem esse nome. Erro de digitação, duas
 * pessoas ou empate devolve nulo, e a venda fica em "Vendas para conferir".
 */
create or replace function public.referral_affiliate_for(p_referred_by text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with typed as (
    select t.words, array_to_string(t.words, '') as joined
    from (select public.referral_name_words(p_referred_by) as words) t
    where cardinality(t.words) > 0
  ),
  named as (
    select a.id, a.code, n.words, array_to_string(n.words, '') as joined, cardinality(n.words) as size
    from public.affiliates a
    cross join lateral (select public.referral_name_words(a.name) as words) n
    where a.status = 'approved'
  ),
  matched as (
    select n.id
    from named n cross join typed t
    where t.joined = n.joined
      or (n.size >= 2 and t.joined = n.words[1] || n.words[n.size])
      or t.joined = n.words[1]
      or t.joined = n.code
      or exists (select 1 from public.affiliate_code_aliases l where l.affiliate_id = n.id and l.code = t.joined)
      -- "@athaisfavero": o nome inteiro dentro de uma palavra só. Nome curto fica de fora para não casar por acaso.
      or (cardinality(t.words) = 1 and n.size >= 2 and char_length(n.joined) >= 8 and position(n.joined in t.joined) > 0)
  )
  select (array_agg(m.id))[1] from matched m having count(*) = 1;
$$;

revoke all on function public.referral_name_words(text) from public, anon, authenticated;
revoke all on function public.referral_affiliate_for(text) from public, anon, authenticated;

/** Igual à versão de 20270101120000, mais o último caso: sem cupom, link nem WhatsApp, vale o "Quem indicou?". */
create or replace function public.affiliate_commission_on_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  program public.affiliate_program;
  coupon_owner uuid;
  whatsapp_owner uuid;
  named_owner uuid;
begin
  if new.status = 'paid' then
    select * into program from public.affiliate_program;
    if not program.enabled then
      return null;
    end if;

    select c.affiliate_id into coupon_owner
      from public.orders lead_order join public.coupons c on c.id = lead_order.coupon_id
      where lead_order.code = coalesce(new.cart_code, new.code);
    if coupon_owner is not null then
      perform public.create_affiliate_commission(new, coupon_owner, 'coupon');
    elsif new.affiliate_id is not null then
      perform public.create_affiliate_commission(new, new.affiliate_id, case when new.affiliate_click_id is null then 'manual' else 'link' end);
    else
      whatsapp_owner := public.whatsapp_affiliate_for(new.customer_whatsapp);
      if whatsapp_owner is not null then
        perform public.create_affiliate_commission(new, whatsapp_owner, 'whatsapp');
      else
        named_owner := public.referral_affiliate_for(new.customer_referred_by);
        if named_owner is not null and public.create_affiliate_commission(new, named_owner, 'manual') then
          update public.orders set affiliate_id = named_owner where id = new.id;
        end if;
      end if;
    end if;
  elsif new.status = 'delivered' then
    update public.affiliate_commissions c
      set release_at = coalesce(new.delivered_at, now()) + make_interval(days => (select s.guarantee_days from public.store_settings s))
      where c.order_id = new.id and c.status = 'pending';
  elsif new.status = 'canceled' then
    update public.affiliate_commissions c
      set status = 'canceled', canceled_reason = 'order_canceled'
      where c.order_id = new.id and c.status = 'pending';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Nome do afiliado na mensagem do link
-- ---------------------------------------------------------------------------

/** Só o primeiro nome, só de afiliado aprovado: é o que o cliente lê em "Vim por indicação de ...". */
create or replace function public.affiliate_first_name(p_code text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select initcap(split_part(btrim(a.name), ' ', 1))
  from public.affiliates a
  where a.id = public.approved_affiliate_by_code(p_code);
$$;

revoke all on function public.affiliate_first_name(text) from public;
grant execute on function public.affiliate_first_name(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Venda por fora e troca de conta
-- ---------------------------------------------------------------------------

/**
 * Trava a conta e confere se dá para entregar: nem vendida, nem presa a um pedido do site. Pedido pago só prende a
 * conta reservada: se o Jota já devolveu a conta para "disponível", ela pode sair de novo (o checkout faz igual).
 */
create or replace function public.lock_account_to_hand_over(p_account_id uuid)
returns public.accounts
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.accounts;
begin
  select * into target from public.accounts where id = p_account_id for update;
  if not found then
    raise exception 'account_not_found' using errcode = 'P0001';
  end if;
  if target.status = 'sold' or exists (
    select 1 from public.orders o
    where o.account_id = target.id
      and ((o.status = 'paid' and o.refunded_at is null and target.status = 'reserved')
        or (o.status = 'awaiting_payment' and o.expires_at > now() - make_interval(mins => public.checkout_grace_minutes())))
  ) then
    raise exception 'account_unavailable' using errcode = 'P0001';
  end if;
  return target;
end;
$$;

revoke all on function public.lock_account_to_hand_over(uuid) from public, anon, authenticated;

/** Venda fechada fora do site: a conta vira vendida, o cliente entra na lista e o valor entra no financeiro. */
create or replace function public.register_outside_sale(
  p_account_id uuid,
  p_customer_name text,
  p_customer_whatsapp text,
  p_amount_cents integer,
  p_payment_method text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.accounts;
  buyer_id uuid;
  clean_name text := btrim(coalesce(p_customer_name, ''));
  clean_whatsapp text := regexp_replace(coalesce(p_customer_whatsapp, ''), '\D', '', 'g');
begin
  if not (public.has_permission('accounts') and public.has_permission('finance')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(clean_name) not between 2 and 80 then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  if clean_whatsapp !~ '^[0-9]{10,13}$' then
    raise exception 'invalid_whatsapp' using errcode = 'P0001';
  end if;
  if p_amount_cents is null or p_amount_cents not between 1 and 100000000 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;

  target := public.lock_account_to_hand_over(p_account_id);

  select c.id into buyer_id from public.customers c
    where c.whatsapp is not null and public.whatsapp_phone_key(c.whatsapp) = public.whatsapp_phone_key(clean_whatsapp)
    order by c.created_at limit 1;
  if buyer_id is null then
    insert into public.customers (name, whatsapp) values (clean_name, clean_whatsapp) returning id into buyer_id;
  end if;

  insert into public.revenues (description, category, amount_cents, received_on, payment_method, customer_id, account_id)
  values (
    left('Venda por fora: ' || target.handle, 120), 'account_sale', p_amount_cents,
    (now() at time zone 'America/Sao_Paulo')::date, p_payment_method::public.expense_payment_method, buyer_id, target.id
  );
  update public.accounts set status = 'sold', reserved_until = null where id = target.id;
  perform public.record_audit('outside_sale', 'accounts', target.id::text, jsonb_build_object('handle', target.handle));
end;
$$;

/**
 * Troca a conta de um cliente por outra do estoque. O pedido (ou a venda por fora) passa a apontar para a conta nova,
 * sem lançar receita de novo; a antiga volta para a vitrine quando p_restock. Devolve quem recebe a conta nova.
 */
create or replace function public.swap_customer_account(p_old_account_id uuid, p_new_account_id uuid, p_restock boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_account public.accounts;
  new_account public.accounts;
  sale public.orders;
  outside public.revenues;
  buyer public.customers;
begin
  if not (public.has_permission('accounts') and public.has_permission('orders')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_old_account_id = p_new_account_id then
    raise exception 'invalid_swap' using errcode = 'P0001';
  end if;
  select * into old_account from public.accounts where id = p_old_account_id for update;
  if not found then
    raise exception 'account_not_found' using errcode = 'P0001';
  end if;
  new_account := public.lock_account_to_hand_over(p_new_account_id);

  select * into sale from public.orders o
    where o.account_id = old_account.id and o.status in ('paid', 'delivered') and o.refunded_at is null
    order by o.created_at desc limit 1 for update;
  select * into outside from public.revenues r
    where r.account_id = old_account.id and r.category = 'account_sale'
    order by r.created_at desc limit 1 for update;
  -- Conta que já passou por mais de um cliente: quem está com ela agora é o da venda mais nova.
  if sale.created_at > outside.created_at then
    outside := null;
  elsif outside.created_at >= sale.created_at then
    sale := null;
  end if;
  if sale.id is null and outside.id is null and old_account.status <> 'sold' then
    raise exception 'invalid_swap' using errcode = 'P0001';
  end if;

  if sale.id is not null then
    update public.orders
      set account_id = new_account.id, account_handle = new_account.handle,
          account_name = new_account.display_name, account_platform = new_account.platform
      where id = sale.id;
  elsif outside.id is not null then
    update public.revenues
      set account_id = new_account.id,
          notes = left(concat_ws(E'\n', notes, 'Conta trocada: ' || old_account.handle || ' por ' || new_account.handle), 1000)
      where id = outside.id;
    select * into buyer from public.customers c where c.id = outside.customer_id;
  end if;

  -- Pedido pago e ainda não entregue segue reservado: vira vendida quando o Jota marcar a entrega.
  update public.accounts
    set status = (case when sale.status = 'paid' then 'reserved' else 'sold' end)::public.account_status, reserved_until = null
    where id = new_account.id;
  update public.accounts
    set status = (case when coalesce(p_restock, false) then 'available' else 'sold' end)::public.account_status, reserved_until = null
    where id = old_account.id;
  perform public.record_audit(
    'account_swap', 'accounts', new_account.id::text,
    jsonb_build_object('from', old_account.handle, 'to', new_account.handle, 'order', sale.code)
  );
  return jsonb_build_object(
    'customer_name', coalesce(sale.customer_name, buyer.name),
    'customer_whatsapp', coalesce(sale.customer_whatsapp, buyer.whatsapp),
    'order_code', sale.code
  );
end;
$$;

revoke all on function public.register_outside_sale(uuid, text, text, integer, text) from public, anon;
revoke all on function public.swap_customer_account(uuid, uuid, boolean) from public, anon;
grant execute on function public.register_outside_sale(uuid, text, text, integer, text) to authenticated;
grant execute on function public.swap_customer_account(uuid, uuid, boolean) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270219120000', 'auto_referral_and_outside_sales')
on conflict (version) do nothing;
