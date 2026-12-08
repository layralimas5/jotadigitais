-- Chamado "a conta foi vendida enquanto eu preenchia o checkout" (prints de clientes, 07/12).
-- A reserva só começava no "Finalizar" (create_order, 10 minutos). Enquanto a cliente preenchia os dados, outra pessoa
-- finalizava a mesma conta antes.
--
-- Pré-reserva: quem entra no checkout (uma conta ou o carrinho) fica com as contas guardadas por
-- checkout_prehold_minutes() (5 minutos). Nesse tempo ninguém mais abre o checkout delas nem finaliza. No "Finalizar",
-- o create_order aceita a pré-reserva da própria pessoa e ela vira a reserva normal de 10 minutos. Desistiu ou o tempo
-- acabou: a conta volta sozinha, porque só vale o horário (expires_at). Sem cron.
--
-- Quem é a pessoa: um token anônimo (UUID v4) gerado no navegador e guardado no localStorage. O site manda no cabeçalho
-- x-checkout-holder do start_checkout_hold, do release_checkout_hold e do place_order/place_cart_order; o banco confere
-- o formato e guarda só o hash. Sem o cabeçalho (site antigo em cache), ninguém pré-reserva nada e o create_order trata
-- a pessoa como "outra pessoa": nada muda para quem compra conta livre.
--
-- Freios para um script não segurar a vitrine:
--   - Por pessoa: um carrinho pré-reservado por vez. Recarregar, sair e voltar ou trocar de carrinho dentro dos
--     5 minutos não renova o prazo. Acabou sem compra, outra pré-reserva só depois de
--     checkout_prehold_cooldown_minutes() (10 minutos). Comprar libera na hora.
--   - Por rede (IP do cf-connecting-ip via request_ip(); IPv6 conta por /64): no máximo
--     checkout_prehold_network_max_accounts() (5) contas pré-reservadas ao mesmo tempo e 30 pré-reservas novas por hora
--     (rate_limit_allows, que avisa no sininho). O x-forwarded-for sozinho não serve: o primeiro item é o que o próprio
--     cliente mandou.
--   - Estourou um limite: a pessoa segue o checkout sem pré-reserva, como antes. Ninguém fica impedido de comprar.

-- ---------------------------------------------------------------------------
-- 1. Prazos e limites (um lugar só para trocar)
-- ---------------------------------------------------------------------------

create or replace function public.checkout_prehold_minutes()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 5;
$$;

revoke all on function public.checkout_prehold_minutes() from public, anon, authenticated;

create or replace function public.checkout_prehold_cooldown_minutes()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 10;
$$;

revoke all on function public.checkout_prehold_cooldown_minutes() from public, anon, authenticated;

create or replace function public.checkout_prehold_network_max_accounts()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 5;
$$;

revoke all on function public.checkout_prehold_network_max_accounts() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Tabela
-- ---------------------------------------------------------------------------

-- Uma linha por pré-reserva. Ativa = sem released_at, sem ordered_at e com expires_at no futuro. As linhas que acabaram
-- ficam um dia (a regra de não renovar olha a última da pessoa) e somem no próximo start_checkout_hold.
create table public.checkout_holds (
  id uuid primary key default gen_random_uuid(),
  holder_hash text not null check (holder_hash ~ '^[0-9a-f]{64}$'),
  -- Ordenadas e sem repetição (checkout_hold_ids): o mesmo carrinho é sempre o mesmo array.
  account_ids uuid[] not null check (cardinality(account_ids) > 0),
  client_network text check (char_length(client_network) <= 64),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  released_at timestamptz,
  ordered_at timestamptz,
  constraint checkout_holds_expires_after_start check (expires_at > created_at)
);

comment on table public.checkout_holds is
  'Pré-reserva do checkout: contas guardadas por 5 minutos para quem está preenchendo os dados. Só as funções leem.';
comment on column public.checkout_holds.holder_hash is 'sha256 do token anônimo do navegador (cabeçalho x-checkout-holder).';
comment on column public.checkout_holds.client_network is 'IP de quem pré-reservou (IPv6 por /64), para o limite por rede. Some em 1 dia.';
comment on column public.checkout_holds.released_at is 'A pessoa saiu do checkout: a conta fica livre na hora, mas o prazo dela não renova.';
comment on column public.checkout_holds.ordered_at is 'Virou pedido (create_order): a reserva de 10 minutos assume.';

create index checkout_holds_holder_idx on public.checkout_holds (holder_hash, created_at desc);
create index checkout_holds_accounts_idx on public.checkout_holds using gin (account_ids);
create index checkout_holds_expires_idx on public.checkout_holds (expires_at);

-- Nem o site nem o painel leem a tabela: tudo passa pelas funções abaixo.
alter table public.checkout_holds enable row level security;
revoke all on public.checkout_holds from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Ajudantes internos
-- ---------------------------------------------------------------------------

/** Hash do token do cabeçalho x-checkout-holder. Nulo quando falta ou não é um UUID v4. */
create or replace function public.request_checkout_holder()
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when token ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      then encode(extensions.digest(token, 'sha256'), 'hex')
  end
  from (select public.request_header('x-checkout-holder') as token) header;
$$;

revoke all on function public.request_checkout_holder() from public, anon, authenticated;

/** Contas da pré-reserva: sem nulo, sem repetição, de 1 ao máximo do carrinho, ordenadas. Erro: invalid_cart. */
create or replace function public.checkout_hold_ids(p_account_ids uuid[])
returns uuid[]
language plpgsql
stable
set search_path = ''
as $$
declare
  ids uuid[];
begin
  select array_agg(distinct id order by id) into ids
  from unnest(coalesce(p_account_ids, '{}'::uuid[])) as id
  where id is not null;
  if ids is null
     or cardinality(ids) <> cardinality(p_account_ids)
     or cardinality(ids) > public.cart_max_items() then
    raise exception 'invalid_cart' using errcode = 'P0001';
  end if;
  return ids;
end;
$$;

revoke all on function public.checkout_hold_ids(uuid[]) from public, anon, authenticated;

/**
 * Rede de um IP para os limites: o próprio IPv4; no IPv6, o /64 (cada aparelho costuma ganhar um /64 inteiro, então
 * trocar de endereço dentro dele não fura o limite). IPv4 escrito como IPv6 (::ffff:1.2.3.4) conta como o IPv4.
 * Texto que não é IP volta como veio.
 */
create or replace function public.rate_limit_network(p_ip text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  address inet;
begin
  if nullif(btrim(coalesce(p_ip, '')), '') is null then
    return null;
  end if;
  begin
    address := btrim(p_ip)::inet;
  exception when invalid_text_representation then
    return left(btrim(p_ip), 64);
  end;
  if address <<= '::ffff:0:0/96'::inet then
    return regexp_replace(host(address), '^::ffff:', '');
  end if;
  if family(address) = 6 then
    return network(set_masklen(address, 64))::text;
  end if;
  return host(address);
end;
$$;

revoke all on function public.rate_limit_network(text) from public, anon, authenticated;

/** Segundos até o prazo, arredondados para cima e nunca negativos (o site conta no relógio dele, sem depender da hora do aparelho). */
create or replace function public.checkout_seconds_left(p_until timestamptz)
returns integer
language sql
stable
set search_path = ''
as $$
  select greatest(0, ceil(extract(epoch from (p_until - now()))))::integer;
$$;

revoke all on function public.checkout_seconds_left(timestamptz) from public, anon, authenticated;

/** Contas como o site mostra no aviso: id e @, em ordem de @. */
create or replace function public.checkout_hold_accounts(p_account_ids uuid[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'handle', a.handle) order by a.handle), '[]'::jsonb)
  from public.accounts a
  where a.id = any(p_account_ids);
$$;

revoke all on function public.checkout_hold_accounts(uuid[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Começar e liberar (o site chama ao entrar e ao sair do checkout)
-- ---------------------------------------------------------------------------

/**
 * Guarda as contas para quem entrou no checkout. Devolve o que o site mostra:
 *   held           guardadas para a pessoa (expires_at, seconds_left). Mesmo carrinho de novo: o mesmo prazo.
 *   held_by_other  alguém está finalizando (accounts, seconds_left até voltarem)
 *   unavailable    vendidas ou reservadas por pedido (accounts)
 *   busy           a pessoa já tem outro carrinho pré-reservado (accounts dele, seconds_left)
 *   expired        a pré-reserva da pessoa acabou há pouco: não renova (segue sem pré-reserva)
 *   limited        limite da rede: segue sem pré-reserva
 * Erros: invalid_holder (sem cabeçalho válido), invalid_cart, account_not_found.
 */
create or replace function public.start_checkout_hold(p_account_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  holder text := public.request_checkout_holder();
  ids uuid[] := public.checkout_hold_ids(p_account_ids);
  network text := public.rate_limit_network(public.request_ip());
  taken uuid[];
  other_ids uuid[];
  other_until timestamptz;
  mine public.checkout_holds;
  held_from_network integer;
  ends_at timestamptz;
begin
  if holder is null then
    raise exception 'invalid_holder' using errcode = 'P0001';
  end if;
  -- Duas abas da mesma pessoa pedindo juntas não criam duas pré-reservas.
  perform pg_advisory_xact_lock(hashtextextended('checkout_hold:' || holder, 0));

  if (select count(*) from public.accounts a where a.id = any(ids)) <> cardinality(ids) then
    raise exception 'account_not_found' using errcode = 'P0001';
  end if;
  -- Mesma ordem de trava do place_cart_order: quem pede as mesmas contas espera a vez, ninguém se trava.
  perform 1 from public.accounts a where a.id = any(ids) order by a.id for update;

  -- Vendida, reservada ou com pedido na folga do pagamento: a mesma conferência do create_order.
  select array_agg(a.id) into taken
  from public.accounts a
  where a.id = any(ids)
    and (a.status = 'sold'
      or (a.status = 'reserved' and (a.reserved_until is null or a.reserved_until > now()))
      or exists (
        select 1 from public.orders o
        where o.account_id = a.id and o.status = 'awaiting_payment'
          and o.expires_at > now() - make_interval(mins => public.checkout_grace_minutes())
      ));
  if taken is not null then
    return jsonb_build_object('status', 'unavailable', 'accounts', public.checkout_hold_accounts(taken));
  end if;

  select array_agg(distinct held.account_id), max(held.until) into other_ids, other_until
  from (
    select unnest(h.account_ids) as account_id, h.expires_at as until
    from public.checkout_holds h
    where h.account_ids && ids
      and h.holder_hash <> holder
      and h.released_at is null and h.ordered_at is null and h.expires_at > now()
  ) held
  where held.account_id = any(ids);
  if other_ids is not null then
    return jsonb_build_object(
      'status', 'held_by_other',
      'accounts', public.checkout_hold_accounts(other_ids),
      'seconds_left', public.checkout_seconds_left(other_until)
    );
  end if;

  select * into mine from public.checkout_holds h where h.holder_hash = holder order by h.created_at desc limit 1;

  if found and mine.ordered_at is null and mine.expires_at > now() then
    if mine.released_at is null and mine.account_ids = ids then
      return jsonb_build_object('status', 'held', 'expires_at', mine.expires_at, 'seconds_left', public.checkout_seconds_left(mine.expires_at));
    end if;
    if mine.released_at is null then
      return jsonb_build_object(
        'status', 'busy',
        'accounts', public.checkout_hold_accounts(mine.account_ids),
        'seconds_left', public.checkout_seconds_left(mine.expires_at)
      );
    end if;
    -- Saiu e voltou (ou trocou de carrinho) dentro dos 5 minutos: o prazo continua o mesmo.
    ends_at := mine.expires_at;
  elsif found and mine.ordered_at is null
        and mine.expires_at > now() - make_interval(mins => public.checkout_prehold_cooldown_minutes()) then
    return jsonb_build_object('status', 'expired');
  else
    ends_at := now() + make_interval(mins => public.checkout_prehold_minutes());
  end if;

  -- Limites da rede, também para quem volta com outro carrinho: passou deles, o checkout segue sem pré-reserva.
  if network is not null then
    select coalesce(sum(cardinality(h.account_ids)), 0) into held_from_network
    from public.checkout_holds h
    where h.client_network = network
      and h.released_at is null and h.ordered_at is null and h.expires_at > now();
    if held_from_network + cardinality(ids) > public.checkout_prehold_network_max_accounts() then
      return jsonb_build_object('status', 'limited');
    end if;
  end if;
  if not public.rate_limit_allows(
    'checkout-hold:' || coalesce('net:' || network, 'holder:' || holder), 'a pré-reserva do checkout', 30, interval '1 hour'
  ) then
    return jsonb_build_object('status', 'limited');
  end if;

  delete from public.checkout_holds where expires_at < now() - interval '1 day';
  insert into public.checkout_holds (holder_hash, account_ids, client_network, expires_at)
  values (holder, ids, network, ends_at);
  return jsonb_build_object('status', 'held', 'expires_at', ends_at, 'seconds_left', public.checkout_seconds_left(ends_at));
end;
$$;

revoke all on function public.start_checkout_hold(uuid[]) from public, anon, authenticated;
grant execute on function public.start_checkout_hold(uuid[]) to anon, authenticated;

/**
 * A pessoa saiu do checkout destas contas: ficam livres na hora. Só solta a pré-reserva ativa com exatamente estas
 * contas, para a aba antiga não soltar o carrinho que a pessoa abriu em outra. O prazo dela não renova (ver start).
 */
create or replace function public.release_checkout_hold(p_account_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  holder text := public.request_checkout_holder();
  ids uuid[] := public.checkout_hold_ids(p_account_ids);
begin
  if holder is null then
    raise exception 'invalid_holder' using errcode = 'P0001';
  end if;
  update public.checkout_holds h
    set released_at = now()
    where h.holder_hash = holder
      and h.account_ids = ids
      and h.released_at is null and h.ordered_at is null and h.expires_at > now();
end;
$$;

revoke all on function public.release_checkout_hold(uuid[]) from public, anon, authenticated;
grant execute on function public.release_checkout_hold(uuid[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. No "Finalizar" (create_order, com a conta já travada)
-- ---------------------------------------------------------------------------

/**
 * Conta guardada para outra pessoa não é vendida: account_unavailable (o site antigo já mostra "não está mais
 * disponível"), com detail 'checkout_hold' e no hint o @ e os segundos até ela voltar (o site novo avisa
 * "Alguém está finalizando a compra..."). A pré-reserva da própria pessoa vira pedido: a reserva de 10 minutos assume
 * e a regra de não renovar recomeça do zero.
 */
create or replace function public.claim_checkout_hold(p_account_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  holder text := public.request_checkout_holder();
  other_until timestamptz;
begin
  select max(h.expires_at) into other_until
  from public.checkout_holds h
  where h.account_ids @> array[p_account_id]
    and h.holder_hash is distinct from holder
    and h.released_at is null and h.ordered_at is null and h.expires_at > now();
  if other_until is not null then
    raise exception 'account_unavailable' using
      errcode = 'P0001',
      detail = 'checkout_hold',
      hint = jsonb_build_object(
        'handle', (select a.handle from public.accounts a where a.id = p_account_id),
        'seconds_left', public.checkout_seconds_left(other_until)
      )::text;
  end if;

  if holder is not null then
    update public.checkout_holds h
      set ordered_at = now()
      where h.holder_hash = holder and h.account_ids @> array[p_account_id] and h.ordered_at is null;
  end if;
end;
$$;

revoke all on function public.claim_checkout_hold(uuid) from public, anon, authenticated;

-- create_order: uma linha nova, logo depois da conferência de vendida/reservada e antes de criar o pedido.
-- Troca no corpo que está no banco (mesmo padrão da 20261226120000), para não apagar nada que tenha mudado nele.
-- Em 07/12 o corpo de produção era idêntico ao da 20270104120000 (conferido por md5). Se o trecho de referência não
-- aparecer exatamente uma vez, a migration para aqui e nada é aplicado.
do $do$
declare
  target constant regprocedure :=
    'public.create_order(uuid, text, text, text, text, date, text, text, text, public.payment_method, integer, text)'::regprocedure;
  anchor constant text := E'  update public.orders set status = ''canceled''\n    where account_id = acc.id and status = ''awaiting_payment'';';
  claim constant text := E'  -- Pré-reserva do checkout (20270201120000): conta guardada para outra pessoa não é vendida.\n'
    || E'  perform public.claim_checkout_hold(acc.id);\n\n';
  body text := replace(pg_get_functiondef(target), E'\r\n', E'\n');
  hits integer;
begin
  if position('claim_checkout_hold' in body) > 0 then
    raise notice 'create_order já confere a pré-reserva: nada a fazer.';
    return;
  end if;
  hits := (length(body) - length(replace(body, anchor, ''))) / length(anchor);
  if hits <> 1 then
    raise exception 'create_order mudou: o trecho onde entra a pré-reserva aparece % vez(es). Revise antes de aplicar.', hits;
  end if;
  execute replace(body, anchor, claim || anchor);
  if position('perform public.claim_checkout_hold(acc.id);' in pg_get_functiondef(target)) = 0 then
    raise exception 'create_order ficou sem a conferência da pré-reserva.';
  end if;
end;
$do$;
