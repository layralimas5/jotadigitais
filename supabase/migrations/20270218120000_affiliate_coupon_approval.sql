-- Cupom criado pelo afiliado passa pela aprovação da loja e o link de afiliado vira permanente (chamado 40e69d94).
--
-- A. O cupom que o afiliado cria no painel nasce desativado, em análise. A loja aprova ou recusa na ficha dele. Ligar o
--    cupom por qualquer tela (a aba Cupons, por exemplo) também aprova.
-- B. `link_days` aceita 36500 (100 anos) = permanente. É número, e não nulo, para as funções que somam o prazo
--    continuarem iguais.

-- ---------------------------------------------------------------------------
-- A. Aprovação do cupom
-- ---------------------------------------------------------------------------

-- Nulo = cupom criado pela loja (não passa por análise).
alter table public.coupons
  add column affiliate_review text check (affiliate_review in ('pending', 'approved', 'rejected'));

update public.coupons set affiliate_review = 'approved' where created_by_affiliate;

alter table public.coupons add constraint coupons_review_inactive check (
  affiliate_review is null or affiliate_review = 'approved' or not active
);

create or replace function public.approve_coupon_on_activation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.active and not old.active and new.affiliate_review in ('pending', 'rejected') then
    new.affiliate_review := 'approved';
  end if;
  return new;
end;
$$;

revoke all on function public.approve_coupon_on_activation() from public, anon, authenticated;

create trigger coupons_approve_on_activation before update on public.coupons
  for each row execute function public.approve_coupon_on_activation();

-- Um cupom criado pelo próprio afiliado por vez, valendo ou em análise.
drop index public.coupons_one_self_made_per_affiliate;
create unique index coupons_one_self_made_per_affiliate on public.coupons (affiliate_id)
  where created_by_affiliate and (active or affiliate_review = 'pending');

/**
 * O afiliado aprovado sem cupom valendo pede o dele, sem desconto (a venda conta para ele). Nasce em análise. Até 3 por dia.
 * Erros: invalid_coupon_code, coupon_code_taken, coupon_exists, coupon_pending, too_many_attempts.
 */
create or replace function public.create_my_affiliate_coupon(p_code text)
returns table (code text, kind text, value integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.affiliates;
  clean text := upper(btrim(coalesce(p_code, '')));
  created public.coupons;
begin
  select * into me from public.affiliates a where a.id = public.current_approved_affiliate_id();
  if me.id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if clean !~ '^[A-Z0-9_-]{3,30}$' then
    raise exception 'invalid_coupon_code' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.coupons c
    where c.affiliate_id = me.id and c.active and (c.ends_at is null or c.ends_at > now())
  ) then
    raise exception 'coupon_exists' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.coupons c where c.affiliate_id = me.id and c.affiliate_review = 'pending') then
    raise exception 'coupon_pending' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.coupons c where c.code = clean) then
    raise exception 'coupon_code_taken' using errcode = 'P0001';
  end if;
  if not public.rate_limit_allows('affiliate-coupon:' || me.id::text, 'o cupom do afiliado', 3, interval '1 day') then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;

  insert into public.coupons (code, kind, value, active, affiliate_id, created_by_affiliate, affiliate_review, notes)
  values (clean, 'percent', 0, false, me.id, true, 'pending', 'Cupom de indicação criado pelo afiliado no painel (sem desconto).')
  returning * into created;

  insert into public.notifications (kind, title, body, link)
  values (
    'news',
    'Cupom de afiliado para aprovar',
    me.name || ' pediu o cupom ' || created.code || ' (sem desconto). Aprove ou recuse na ficha dele.',
    '/admin/parceiros/afiliados/' || me.id::text
  );

  return query select created.code, created.kind, created.value;
end;
$$;

revoke all on function public.create_my_affiliate_coupon(text) from public, anon;
grant execute on function public.create_my_affiliate_coupon(text) to authenticated;

/** Último cupom que o afiliado pediu, se ainda está em análise ou foi recusado. */
create or replace function public.my_affiliate_coupon_request()
returns table (code text, review text)
language sql
stable
security definer
set search_path = ''
as $$
  select latest.code, latest.affiliate_review
  from (
    select c.code, c.affiliate_review
    from public.coupons c
    where c.affiliate_id = public.current_approved_affiliate_id() and c.created_by_affiliate
    order by c.created_at desc
    limit 1
  ) latest
  where latest.affiliate_review in ('pending', 'rejected');
$$;

revoke all on function public.my_affiliate_coupon_request() from public, anon;
grant execute on function public.my_affiliate_coupon_request() to authenticated;

-- ---------------------------------------------------------------------------
-- B. Link permanente
-- ---------------------------------------------------------------------------

alter table public.affiliate_program drop constraint affiliate_program_link_days_check;
alter table public.affiliate_program add constraint affiliate_program_link_days_check
  check (link_days between 1 and 365 or link_days = 36500);

-- Pedido do Jota em 15/12.
update public.affiliate_program set link_days = 36500;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270218120000', 'affiliate_coupon_approval')
on conflict do nothing;
