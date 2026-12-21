-- Encomenda: "Sistema de agendar conta e pagar adiantado" (chamado 21013a89). Regras que o Jota respondeu em 19/12:
--   * Preço: o da tabela de preços (account_pricing_rules) para a faixa escolhida.
--   * Prazo: 20 dias a partir do pagamento. Passou disso, o cliente escolhe dinheiro de volta ou crédito na loja
--     (o Jota resolve com os botões de reembolso que já existem; o painel avisa quando vence).
--   * Conta: o cliente leva a primeira que chegar e bater com o pedido (tipo + faixa de seguidores).
--   * Limite: 2 encomendas abertas por tipo de conta ao mesmo tempo.
--   * Liga e desliga quando quiser (store_settings.preorders_enabled, começa desligado).
--
-- A encomenda é um pedido sem conta (orders.account_id nulo) com a faixa em orders.preorder_*. Assim usa o mesmo
-- pagamento (Pix e cartão), o mesmo vencimento da reserva, a mesma página do pedido, a comissão do afiliado e o
-- reembolso. Quando entra no estoque uma conta que bate com a faixa (conta nova anunciada, conta que volta a ficar
-- disponível ou a própria encomenda sendo paga com conta já no estoque), assign_preorders liga a conta ao primeiro da
-- fila: o pedido ganha a conta, ela fica separada para ele e o Jota recebe o aviso para entregar como uma venda normal.

-- ---------------------------------------------------------------------------
-- 1. Regras e interruptor
-- ---------------------------------------------------------------------------

alter table public.store_settings
  add column if not exists preorders_enabled boolean not null default false;

comment on column public.store_settings.preorders_enabled is
  'Encomenda ligada: tipo esgotado mostra "Garantir a próxima" e o cliente paga antes de a conta chegar.';

create or replace function public.preorder_deadline_days()
returns integer
language sql
immutable
set search_path = ''
as $$ select 20 $$;

create or replace function public.preorder_slots_per_category()
returns integer
language sql
immutable
set search_path = ''
as $$ select 2 $$;

revoke all on function public.preorder_deadline_days() from public, anon, authenticated;
revoke all on function public.preorder_slots_per_category() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. A faixa da encomenda no pedido
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists preorder_category text,
  add column if not exists preorder_min_followers integer,
  add column if not exists preorder_max_followers integer,
  add column if not exists preorder_deadline_at timestamptz,
  add column if not exists preorder_assigned_at timestamptz,
  add column if not exists preorder_overdue_notified_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_preorder_category_check') then
    alter table public.orders add constraint orders_preorder_category_check check (
      preorder_category is null
      or preorder_category in ('shop_full', 'shop_pilot', 'tiktok_monetized', 'tiktok', 'instagram', 'youtube', 'facebook')
    );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_preorder_range_check') then
    alter table public.orders add constraint orders_preorder_range_check check (
      (preorder_category is null and preorder_min_followers is null and preorder_max_followers is null)
      or (
        preorder_category is not null and preorder_min_followers >= 0
        and (preorder_max_followers is null or preorder_max_followers > preorder_min_followers)
      )
    );
  end if;
end;
$$;

create index if not exists orders_preorder_queue_idx on public.orders (preorder_category, created_at)
  where preorder_category is not null and preorder_assigned_at is null;

-- ---------------------------------------------------------------------------
-- 3. Faixas: a tabela de preços vira "de X até Y seguidores"
-- ---------------------------------------------------------------------------

/** Cada faixa ativa da tabela de preços vai do mínimo dela até o mínimo da próxima faixa ativa do mesmo tipo. */
create or replace function public.preorder_tiers()
returns table (category text, platform public.platform, min_followers integer, max_followers integer, price_cents integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.category, r.platform, r.min_followers,
    lead(r.min_followers) over (partition by r.category order by r.min_followers),
    r.price_cents
  from public.account_pricing_rules r
  where r.active;
$$;

/** A conta está na faixa: mesmo tipo de estoque e seguidores entre o mínimo (incluso) e o máximo (excluso). */
create or replace function public.account_fits_preorder(p_account public.accounts, p_category text, p_min integer, p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select public.account_stock_category(p_account) = p_category
    and p_account.followers >= p_min
    and (p_max is null or p_account.followers < p_max);
$$;

/** Disponível para venda agora, com a mesma regra do create_order (reserva vencida conta como livre). */
create or replace function public.account_is_free(p_account public.accounts)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_account.status = 'available'
    or (p_account.status = 'reserved' and p_account.reserved_until is not null and p_account.reserved_until <= now());
$$;

/** Encomendas que ocupam vaga: pagas à espera da conta, ou aguardando o pagamento dentro do prazo da reserva. */
create or replace function public.open_preorders_in(p_category text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.orders o
  where o.preorder_category = p_category
    and o.account_id is null
    and o.refunded_at is null
    and (o.status = 'paid' or (o.status = 'awaiting_payment' and o.expires_at > now()));
$$;

revoke all on function public.preorder_tiers() from public, anon, authenticated;
revoke all on function public.account_fits_preorder(public.accounts, text, integer, integer) from public, anon, authenticated;
revoke all on function public.account_is_free(public.accounts) from public, anon, authenticated;
revoke all on function public.open_preorders_in(text) from public, anon, authenticated;

/**
 * O que o site oferece: faixas sem nenhuma conta livre no estoque, com quantas vagas de encomenda o tipo ainda tem.
 * Vazio com a encomenda desligada. Só a faixa e o preço, nada de cliente.
 */
create or replace function public.preorder_options()
returns table (category text, platform public.platform, min_followers integer, max_followers integer, price_cents integer, open_slots integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.category, t.platform, t.min_followers, t.max_followers, t.price_cents,
    greatest(public.preorder_slots_per_category() - public.open_preorders_in(t.category), 0)
  from public.preorder_tiers() t
  where coalesce((select s.preorders_enabled from public.store_settings s where s.id), false)
    and not exists (
      select 1 from public.accounts a
      where public.account_is_free(a) and public.account_fits_preorder(a, t.category, t.min_followers, t.max_followers)
    )
  order by t.category, t.min_followers;
$$;

revoke all on function public.preorder_options() from public;
grant execute on function public.preorder_options() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Registrar a encomenda (checkout do site)
-- ---------------------------------------------------------------------------

create or replace function public.place_preorder(
  p_category text,
  p_min_followers integer,
  p_name text,
  p_whatsapp text,
  p_document text,
  p_payment_method public.payment_method,
  p_terms_version text,
  p_terms_sha256 text,
  p_privacy_version text,
  p_privacy_sha256 text,
  p_source text,
  p_referred_by text,
  p_first_part_cents integer,
  p_installments integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  client_ip text := left(public.request_ip(), 64);
  client_agent text := left(public.request_header('user-agent'), 400);
  open_from_ip integer;
  open_orders integer;
  clean_source public.lead_source;
  clean_referred_by text := nullif(regexp_replace(btrim(coalesce(p_referred_by, '')), '\s+', ' ', 'g'), '');
  clean_name text := btrim(coalesce(p_name, ''));
  -- Mesma limpeza do create_order: "+" com DDI diferente de 55 é número de fora.
  clean_whatsapp text := case
    when btrim(coalesce(p_whatsapp, '')) like '+%' and regexp_replace(p_whatsapp, '\D', '', 'g') not like '55%'
      then '+' || regexp_replace(p_whatsapp, '\D', '', 'g')
    else regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g')
  end;
  clean_document text := regexp_replace(coalesce(p_document, ''), '\D', '', 'g');
  min_part constant integer := 500;
  split boolean := p_payment_method::text in ('two_cards', 'card_pix');
  tier record;
  new_order public.orders;
  attempt integer := 0;
begin
  if not coalesce((select s.preorders_enabled from public.store_settings s where s.id), false) then
    raise exception 'preorders_disabled' using errcode = 'P0001';
  end if;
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

  if char_length(clean_name) < 3 or char_length(clean_name) > 120 then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  if clean_whatsapp !~ '^(\d{10,13}|\+[1-9]\d{7,14})$' then
    raise exception 'invalid_whatsapp' using errcode = 'P0001';
  end if;
  if not public.is_valid_document(clean_document) then
    raise exception 'invalid_document' using errcode = 'P0001';
  end if;

  -- Os mesmos freios do checkout de conta.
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
  select count(distinct coalesce(o.cart_code, o.code)) into open_orders from public.orders o
    where o.status = 'awaiting_payment' and o.expires_at > now()
      and (o.customer_whatsapp = clean_whatsapp or o.customer_document_hash = public.hash_pii(clean_document));
  if open_orders >= 2 then
    raise exception 'too_many_open_orders' using errcode = 'P0001';
  end if;

  -- Duas pessoas encomendando o mesmo tipo ao mesmo tempo não passam juntas do limite de vagas.
  perform pg_advisory_xact_lock(hashtextextended('preorder:' || coalesce(p_category, ''), 0));

  select * into tier from public.preorder_tiers() t where t.category = p_category and t.min_followers = p_min_followers;
  if tier.category is null then
    raise exception 'preorder_tier_not_found' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.accounts a
    where public.account_is_free(a) and public.account_fits_preorder(a, tier.category, tier.min_followers, tier.max_followers)
  ) then
    raise exception 'preorder_in_stock' using errcode = 'P0001';
  end if;
  if public.open_preorders_in(tier.category) >= public.preorder_slots_per_category() then
    raise exception 'preorder_full' using errcode = 'P0001';
  end if;

  loop
    attempt := attempt + 1;
    begin
      insert into public.orders (
        code, account_id, account_handle, account_name, account_platform,
        customer_name, customer_email, customer_whatsapp, customer_document,
        payment_method, total_cents, expires_at,
        customer_source, customer_referred_by,
        preorder_category, preorder_min_followers, preorder_max_followers
      ) values (
        public.generate_order_code(), null, 'Encomenda', 'Encomenda', tier.platform,
        clean_name, null, clean_whatsapp, clean_document,
        p_payment_method, tier.price_cents, now() + make_interval(mins => public.checkout_hold_minutes()),
        clean_source, clean_referred_by,
        tier.category, tier.min_followers, tier.max_followers
      ) returning * into new_order;
      exit;
    exception when unique_violation then
      if attempt >= 5 then
        raise;
      end if;
    end;
  end loop;

  if split and (p_first_part_cents is null or p_first_part_cents < min_part or new_order.total_cents - p_first_part_cents < min_part) then
    raise exception 'invalid_split' using errcode = 'P0001';
  end if;

  insert into public.order_payments (order_id, position, method, provider, amount_cents)
  select new_order.id, part.position, part.method, case part.method when 'card' then 'infinitepay' else 'nubank' end, part.amount
  from (
    values
      (1, case when p_payment_method::text = 'pix' then 'pix' else 'card' end,
          case when split then p_first_part_cents else new_order.total_cents end),
      (2, case when p_payment_method::text = 'two_cards' then 'card' else 'pix' end,
          new_order.total_cents - coalesce(p_first_part_cents, 0))
  ) as part (position, method, amount)
  where part.position = 1 or split;

  if p_installments is not null then
    update public.order_payments set requested_installments = p_installments
      where order_id = new_order.id and method = 'card';
  end if;

  insert into public.consent_records (order_id, document_slug, document_version, document_sha256, ip_address, user_agent)
  values
    (new_order.id, 'terms', p_terms_version, p_terms_sha256, client_ip, client_agent),
    (new_order.id, 'privacy', p_privacy_version, p_privacy_sha256, client_ip, client_agent);

  select * into new_order from public.orders where id = new_order.id;
  return public.public_order_json(new_order);
end;
$$;

revoke all on function public.place_preorder(text, integer, text, text, text, public.payment_method, text, text, text, text, text, text, integer, integer) from public;
grant execute on function public.place_preorder(text, integer, text, text, text, public.payment_method, text, text, text, text, text, text, integer, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Fila: a primeira conta que bater vai para a encomenda mais antiga
-- ---------------------------------------------------------------------------

/**
 * Liga contas livres às encomendas pagas que esperam, na ordem do pagamento (a mais antiga primeiro). A conta fica
 * separada para o pedido (reserved sem prazo, como numa compra paga) e o Jota recebe o aviso para entregar.
 * Devolve quantas encomendas receberam conta.
 */
create or replace function public.assign_preorders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  waiting record;
  acc public.accounts;
  assigned integer := 0;
begin
  for waiting in
    select o.id, o.code, o.preorder_category, o.preorder_min_followers, o.preorder_max_followers
    from public.orders o
    where o.preorder_category is not null and o.account_id is null and o.status = 'paid' and o.refunded_at is null
    order by o.preorder_deadline_at nulls last, o.created_at, o.code
    for update skip locked
  loop
    select a.* into acc from public.accounts a
      where public.account_is_free(a)
        and public.account_fits_preorder(a, waiting.preorder_category, waiting.preorder_min_followers, waiting.preorder_max_followers)
        and not exists (
          select 1 from public.orders other
          where other.account_id = a.id and other.status = 'awaiting_payment'
            and other.expires_at > now() - make_interval(mins => public.checkout_grace_minutes())
        )
      order by a.created_at, a.id
      limit 1
      for update skip locked;
    continue when acc.id is null;

    update public.accounts set status = 'reserved', reserved_until = null where id = acc.id;
    update public.orders
      set account_id = acc.id, account_handle = acc.handle, account_name = acc.display_name,
          account_platform = acc.platform, preorder_assigned_at = now()
      where id = waiting.id;

    insert into public.notifications (kind, title, body, link)
    values (
      'order',
      'Encomenda ' || waiting.code || ' recebeu conta',
      'A conta ' || acc.handle || ' foi separada para a encomenda ' || waiting.code || '. Falta entregar.',
      '/admin/pedidos'
    );
    assigned := assigned + 1;
    acc := null;
  end loop;
  return assigned;
end;
$$;

revoke all on function public.assign_preorders() from public, anon, authenticated;

create or replace function public.assign_preorders_on_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assign_preorders();
  return null;
end;
$$;

revoke all on function public.assign_preorders_on_stock() from public, anon, authenticated;

drop trigger if exists accounts_assign_preorders on public.accounts;
create trigger accounts_assign_preorders after insert or update of status, followers, stats, platform on public.accounts
  for each row
  when (new.status = 'available')
  execute function public.assign_preorders_on_stock();

-- ---------------------------------------------------------------------------
-- 6. Status da encomenda
-- ---------------------------------------------------------------------------

/**
 * Paga: começa o prazo de 20 dias. Entregue só depois de ter conta: sem conta não há o que entregar.
 * Roda antes do orders_sync_status (ordem alfabética dos gatilhos).
 */
create or replace function public.preorder_status_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.preorder_category is null then
    return new;
  end if;
  if new.status = 'delivered' and new.account_id is null then
    raise exception 'preorder_without_account' using errcode = 'P0001';
  end if;
  if new.status = 'paid' and old.status <> 'paid' and new.preorder_deadline_at is null then
    new.preorder_deadline_at := now() + make_interval(days => public.preorder_deadline_days());
  end if;
  return new;
end;
$$;

revoke all on function public.preorder_status_guard() from public, anon, authenticated;

drop trigger if exists orders_preorder_status on public.orders;
create trigger orders_preorder_status before update of status on public.orders
  for each row execute function public.preorder_status_guard();

/** Encomenda paga com conta já no estoque (chegou enquanto o cliente pagava): liga na hora. */
create or replace function public.assign_preorders_on_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assign_preorders();
  return null;
end;
$$;

revoke all on function public.assign_preorders_on_paid() from public, anon, authenticated;

drop trigger if exists orders_preorder_assign on public.orders;
create trigger orders_preorder_assign after update of status on public.orders
  for each row
  when (new.preorder_category is not null and new.account_id is null and new.status = 'paid' and old.status <> 'paid')
  execute function public.assign_preorders_on_paid();

-- Encomenda paga ainda sem conta não recebe a mensagem automática de "toque para receber o acesso".
drop trigger if exists orders_queue_whatsapp_payment on public.orders;
create trigger orders_queue_whatsapp_payment after update of status on public.orders
  for each row
  when (new.preorder_category is null or new.account_id is not null)
  execute function public.queue_whatsapp_payment();

-- ---------------------------------------------------------------------------
-- 7. Prazo vencido: aviso no painel, uma vez por encomenda
-- ---------------------------------------------------------------------------

create or replace function public.notify_overdue_preorders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  late record;
  total integer := 0;
begin
  for late in
    update public.orders o
      set preorder_overdue_notified_at = now()
      where o.preorder_category is not null and o.account_id is null and o.status = 'paid' and o.refunded_at is null
        and o.preorder_deadline_at <= now() and o.preorder_overdue_notified_at is null
      returning o.code, o.customer_name
  loop
    insert into public.notifications (kind, title, body, link)
    values (
      'order',
      'Encomenda ' || late.code || ' passou dos ' || public.preorder_deadline_days() || ' dias',
      late.customer_name || ' ainda espera a conta. Combine com o cliente: dinheiro de volta ou crédito na loja (Reembolsar).',
      '/admin/pedidos'
    );
    total := total + 1;
  end loop;
  return total;
end;
$$;

revoke all on function public.notify_overdue_preorders() from public, anon, authenticated;

-- Todo dia às 9h de Brasília.
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('encomendas-vencidas', '0 12 * * *', $cmd$select public.notify_overdue_preorders()$cmd$);
  end if;
end;
$do$;

-- ---------------------------------------------------------------------------
-- 8. Página do pedido: a faixa e o prazo da encomenda
-- ---------------------------------------------------------------------------

-- Mesmo padrão da 20270211120000: uma linha a mais no corpo que está no banco.
do $do$
declare
  body text;
  anchor constant text := E'    ''cart_code'', o.cart_code,\n';
  hits integer;
begin
  body := replace(pg_get_functiondef('public.public_order_json(public.orders)'::regprocedure), E'\r\n', E'\n');
  if position('preorder_category' in body) > 0 then
    raise notice 'public_order_json já tem a encomenda: nada a fazer.';
    return;
  end if;
  hits := (length(body) - length(replace(body, anchor, ''))) / length(anchor);
  if hits <> 1 then
    raise exception 'public_order_json mudou: o trecho de referência aparece % vez(es). Revise antes de aplicar.', hits;
  end if;
  execute replace(
    body,
    anchor,
    anchor
      || E'    ''preorder'', case when o.preorder_category is null then null else jsonb_build_object(\n'
      || E'      ''category'', o.preorder_category,\n'
      || E'      ''min_followers'', o.preorder_min_followers,\n'
      || E'      ''max_followers'', o.preorder_max_followers,\n'
      || E'      ''deadline_at'', o.preorder_deadline_at,\n'
      || E'      ''assigned_at'', o.preorder_assigned_at\n'
      || E'    ) end,\n'
  );
end;
$do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270226120000', 'preorders')
on conflict (version) do nothing;
