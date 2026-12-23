-- "Conta banida" na troca de conta (chamado do Jota: "quando clicar na conta pra trocar por outra ter como deixar conta
-- banida, aí ela fica ali em observação pra mim fazer outra coisa com ela"). A conta banida fica numa lista de observação
-- que só o painel lê, fora da vitrine, até o Jota tirar ou mudar o status dela.

create table public.account_bans (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  banned_at timestamptz not null default now(),
  note text constraint account_bans_note_check check (note is null or char_length(note) <= 280)
);

alter table public.account_bans enable row level security;

create policy "accounts staff read bans" on public.account_bans
  for select to authenticated using ((select public.has_permission('accounts')));

create policy "accounts staff delete bans" on public.account_bans
  for delete to authenticated using ((select public.has_permission('accounts')));

-- Entrar em observação é só pelas funções abaixo.
revoke all on public.account_bans from anon, authenticated;
grant select, delete on public.account_bans to authenticated;

/** Põe a conta em observação. Só as funções de conta banida chamam. */
create or replace function public.watch_banned_account(p_account_id uuid, p_note text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.account_bans (account_id, note) values (p_account_id, p_note)
  on conflict (account_id) do update set banned_at = now(), note = excluded.note;
$$;

revoke all on function public.watch_banned_account(uuid, text) from public, anon, authenticated;

/** Conta recuperada: ao voltar para Disponível ou Reservada, sai da observação. */
create or replace function public.clear_account_ban()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.account_bans where account_id = new.id;
  return new;
end;
$$;

revoke all on function public.clear_account_ban() from public, anon, authenticated;

create trigger accounts_clear_ban after update of status on public.accounts
  for each row when (new.status <> 'sold' and old.status is distinct from new.status)
  execute function public.clear_account_ban();

/**
 * Troca a conta banida de um cliente por outra do estoque, pela lista de contas. Igual à troca comum sem devolver para a
 * vitrine, com as regras de "Conta banida" do pedido: a comissão pendente é cancelada e o pedido vai para Banidas.
 */
create or replace function public.swap_banned_account(p_old_account_id uuid, p_new_account_id uuid, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
  old_handle text;
  swapped jsonb;
  sale_id uuid;
begin
  if clean_note is not null and char_length(clean_note) > 280 then
    raise exception 'invalid_note' using errcode = 'P0001';
  end if;
  select a.handle into old_handle from public.accounts a where a.id = p_old_account_id;
  -- Confere permissão, estoque e quem está com a conta.
  swapped := public.swap_customer_account(p_old_account_id, p_new_account_id, false);

  if swapped ->> 'order_code' is not null then
    update public.orders
      set banned_at = now(), banned_account_handle = old_handle, ban_resolution = 'replacement', ban_note = clean_note
      where code = swapped ->> 'order_code'
      returning id into sale_id;
    update public.affiliate_commissions c
      set status = 'canceled', canceled_reason = 'account_banned'
      where c.order_id = sale_id and c.status = 'pending' and c.payout_id is null;
  end if;

  perform public.watch_banned_account(p_old_account_id, clean_note);
  perform public.record_audit(
    'account_banned', 'accounts', p_old_account_id::text,
    jsonb_build_object('order', swapped ->> 'order_code', 'account', old_handle, 'resolution', 'replacement')
  );
  return swapped;
end;
$$;

revoke all on function public.swap_banned_account(uuid, uuid, text) from public, anon;
grant execute on function public.swap_banned_account(uuid, uuid, text) to authenticated;

-- Mesmo corpo de 20270223120000, agora pondo a conta em observação também quando a marcação vem do pedido.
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
  perform public.watch_banned_account(target.account_id, clean_note);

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

-- Contas já marcadas como banidas em Pedidos entram na observação. @ repetido fica de fora: não dá para saber qual é.
insert into public.account_bans (account_id, banned_at, note)
select distinct on (a.id) a.id, o.banned_at, o.ban_note
from public.orders o
join public.accounts a on a.handle = o.banned_account_handle and a.status = 'sold'
where o.banned_at is not null
  and (select count(*) from public.accounts same where same.handle = a.handle) = 1
order by a.id, o.banned_at desc
on conflict (account_id) do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270227120000', 'account_bans')
on conflict (version) do nothing;
