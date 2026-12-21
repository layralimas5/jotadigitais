-- Chamados do Jota de 18 a 20/12:
-- 1. "Afiliados": o "Quem indicou?" com nome parecido também credita sozinho ("Thais Favaro", "Thays", "Gimenna").
-- 2. "Conta banida": ao lado do Reembolsar, registra a conta banida, trava a comissão e resolve com dinheiro, saldo
--    ou outra conta. O pedido guarda a conta banida para a contagem em Pedidos > Banidas.

-- ---------------------------------------------------------------------------
-- 1. Quem indicou com erro de digitação
-- ---------------------------------------------------------------------------

/** Distância de edição (Levenshtein) entre palavras curtas, sem depender da extensão fuzzystrmatch. */
create or replace function public.referral_typo_distance(p_a text, p_b text)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  a_len integer := char_length(coalesce(p_a, ''));
  b_len integer := char_length(coalesce(p_b, ''));
  previous integer[];
  current_row integer[];
  i integer;
  j integer;
begin
  if a_len = 0 then return b_len; end if;
  if b_len = 0 then return a_len; end if;
  previous := array(select generate_series(0, b_len));
  for i in 1..a_len loop
    current_row := array[i];
    for j in 1..b_len loop
      current_row := current_row || least(
        previous[j + 1] + 1,
        current_row[j] + 1,
        previous[j] + case when substr(p_a, i, 1) = substr(p_b, j, 1) then 0 else 1 end
      );
    end loop;
    previous := current_row;
  end loop;
  return previous[b_len + 1];
end;
$$;

revoke all on function public.referral_typo_distance(text, text) from public, anon, authenticated;

/**
 * Afiliado aprovado que o cliente citou. Primeiro o que não deixa dúvida (igual a 20270219120000); se nada bater,
 * aceita uma letra trocada, sobrando ou faltando:
 * - no nome completo junto ("thaisfavaro", "athaisfavaro"): até 1 letra, ou 2 quando o nome tem 10 letras ou mais;
 * - na primeira palavra digitada contra o primeiro nome ou o código ("Thays", "Tais do Shop Pro", "Gimenna Souza"),
 *   até 1 letra, só com 4 letras ou mais. Só a primeira palavra: "João Victor" não vira o afiliado Victor.
 * Em qualquer etapa, duas pessoas possíveis devolvem nulo e a venda fica em "Vendas para conferir".
 */
create or replace function public.referral_affiliate_for(p_referred_by text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  typed_words text[] := public.referral_name_words(p_referred_by);
  typed_joined text := array_to_string(typed_words, '');
  exact_ids uuid[];
  similar_ids uuid[];
begin
  if cardinality(typed_words) = 0 then
    return null;
  end if;

  with named as (
    select a.id, a.code, n.words, array_to_string(n.words, '') as joined, cardinality(n.words) as size
    from public.affiliates a
    cross join lateral (select public.referral_name_words(a.name) as words) n
    where a.status = 'approved'
  )
  select coalesce(array_agg(n.id), '{}') into exact_ids
  from named n
  where typed_joined = n.joined
    or (n.size >= 2 and typed_joined = n.words[1] || n.words[n.size])
    or typed_joined = n.words[1]
    or typed_joined = n.code
    or exists (select 1 from public.affiliate_code_aliases l where l.affiliate_id = n.id and l.code = typed_joined)
    or (cardinality(typed_words) = 1 and n.size >= 2 and char_length(n.joined) >= 8 and position(n.joined in typed_joined) > 0);

  if cardinality(exact_ids) = 1 then
    return exact_ids[1];
  end if;
  if cardinality(exact_ids) > 1 then
    return null;
  end if;

  with named as (
    select a.id, a.code, n.words, array_to_string(n.words, '') as joined, cardinality(n.words) as size
    from public.affiliates a
    cross join lateral (select public.referral_name_words(a.name) as words) n
    where a.status = 'approved'
  )
  select coalesce(array_agg(n.id), '{}') into similar_ids
  from named n
  where (n.size >= 2 and char_length(n.joined) >= 6
      and public.referral_typo_distance(typed_joined, n.joined) <= case when char_length(n.joined) >= 10 then 2 else 1 end)
    or (char_length(typed_words[1]) >= 4 and char_length(n.words[1]) >= 4
      and public.referral_typo_distance(typed_words[1], n.words[1]) <= 1)
    or (char_length(typed_words[1]) >= 5 and public.referral_typo_distance(typed_words[1], n.code) <= 1);

  if cardinality(similar_ids) = 1 then
    return similar_ids[1];
  end if;
  return null;
end;
$$;

revoke all on function public.referral_affiliate_for(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Conta banida
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists banned_at timestamptz,
  add column if not exists banned_account_handle text,
  add column if not exists ban_resolution text,
  add column if not exists ban_note text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_ban_resolution_check') then
    alter table public.orders add constraint orders_ban_resolution_check
      check (ban_resolution is null or ban_resolution in ('money', 'credit', 'replacement'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_ban_consistency_check') then
    alter table public.orders add constraint orders_ban_consistency_check
      check ((banned_at is null) = (ban_resolution is null) and (banned_at is null) = (banned_account_handle is null));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_ban_note_check') then
    alter table public.orders add constraint orders_ban_note_check check (ban_note is null or char_length(ban_note) <= 280);
  end if;
end;
$$;

create index if not exists orders_banned_at_idx on public.orders (banned_at) where banned_at is not null;

alter table public.affiliate_commissions drop constraint if exists affiliate_commissions_canceled_reason_check;
alter table public.affiliate_commissions add constraint affiliate_commissions_canceled_reason_check
  check (canceled_reason in ('order_canceled', 'self_purchase', 'manual', 'account_banned'));

/**
 * "Conta banida" no pedido pago ou entregue. A comissão ainda não paga é cancelada e a conta banida nunca volta para a
 * vitrine. O cliente recebe:
 * - money: o dinheiro de volta (igual ao Reembolsar, entra em Reembolsos no Financeiro);
 * - credit: saldo de uso único (igual ao Reembolsar como saldo);
 * - replacement: outra conta do estoque (igual à troca de conta; nada entra de novo no Financeiro).
 * O pedido guarda qual conta foi banida, mesmo depois da troca.
 */
create or replace function public.report_banned_account(
  p_code text,
  p_resolution text,
  p_amount_cents integer,
  p_new_account_id uuid,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.orders;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
  credit_code text;
  swapped jsonb;
begin
  if not public.has_permission('orders') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_resolution is null or p_resolution not in ('money', 'credit', 'replacement') then
    raise exception 'invalid_resolution' using errcode = 'P0001';
  end if;
  if clean_note is not null and char_length(clean_note) > 280 then
    raise exception 'invalid_note' using errcode = 'P0001';
  end if;

  select * into target from public.orders where code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;
  if target.status not in ('paid', 'delivered') or target.refunded_at is not null or target.banned_at is not null
    or target.account_id is null then
    raise exception 'ban_not_allowed' using errcode = 'P0001';
  end if;

  -- Antes do reembolso, que cancelaria a comissão como "pedido cancelado".
  update public.affiliate_commissions c
    set status = 'canceled', canceled_reason = 'account_banned'
    where c.order_id = target.id and c.status = 'pending' and c.payout_id is null;

  if p_resolution = 'money' then
    perform public.refund_order(target.code, p_amount_cents, false, clean_note);
  elsif p_resolution = 'credit' then
    select r.credit_code into credit_code from public.refund_order_to_credit(target.code, p_amount_cents, false, clean_note) r;
  else
    if p_new_account_id is null then
      raise exception 'invalid_swap' using errcode = 'P0001';
    end if;
    swapped := public.swap_customer_account(target.account_id, p_new_account_id, false);
    if swapped ->> 'order_code' is distinct from target.code then
      raise exception 'invalid_swap' using errcode = 'P0001';
    end if;
  end if;

  -- Pedido pago e ainda não entregue deixava a conta reservada: banida, ela sai de vez.
  update public.accounts set status = 'sold', reserved_until = null where id = target.account_id;

  update public.orders
    set banned_at = now(), banned_account_handle = target.account_handle, ban_resolution = p_resolution, ban_note = clean_note
    where id = target.id;

  perform public.record_audit(
    'account_banned', 'orders', target.id::text,
    jsonb_build_object('order', target.code, 'account', target.account_handle, 'resolution', p_resolution)
  );

  return jsonb_build_object('credit_code', credit_code);
end;
$$;

revoke all on function public.report_banned_account(text, text, integer, uuid, text) from public, anon;
grant execute on function public.report_banned_account(text, text, integer, uuid, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270223120000', 'referral_typos_and_banned_accounts')
on conflict (version) do nothing;
