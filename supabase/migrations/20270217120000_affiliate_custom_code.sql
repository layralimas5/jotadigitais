-- Código do link escolhido, cupom de indicação sem desconto e mensagem do WhatsApp editável (chamado 40e69d94).
--
-- A. Código do link: o Jota (ficha do afiliado) ou o próprio afiliado (painel, até 3 trocas por dia) troca o código
--    gerado ("pamelac6e") por um escolhido ("pamela"). O código antigo vira apelido e continua valendo: link, link de
--    WhatsApp e "código: x" da conversa que já foram mandados seguem contando para o mesmo afiliado. Nenhum código
--    (atual ou antigo) se repete entre afiliados.
-- B. Cupom de indicação: cupom de afiliado pode ter 0% (sem desconto). Serve só para a venda contar para ele. O
--    afiliado sem cupom ativo cria o dele pelo painel (sempre 0%). Cupom sem afiliado continua de 1% a 90%.
-- C. Mensagem do WhatsApp editável em Afiliados > Regras e textos. Precisa ter "código: {codigo}", que é o que o
--    sistema lê na conversa para saber quem indicou.

-- ---------------------------------------------------------------------------
-- A. Códigos antigos
-- ---------------------------------------------------------------------------

create table public.affiliate_code_aliases (
  code text primary key check (code ~ '^[a-z0-9]{4,20}$'),
  affiliate_id uuid not null references public.affiliates (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index affiliate_code_aliases_affiliate_idx on public.affiliate_code_aliases (affiliate_id);

alter table public.affiliate_code_aliases enable row level security;

create policy "partners staff read affiliate code aliases" on public.affiliate_code_aliases
  for select to authenticated using ((select public.has_permission('partners')));
create policy "affiliate reads own code aliases" on public.affiliate_code_aliases
  for select to authenticated using (affiliate_id = (select public.current_affiliate_id()));

revoke all on public.affiliate_code_aliases from anon, authenticated;
grant select on public.affiliate_code_aliases to authenticated;

/** Código atual de um afiliado não pode ser o código antigo de outro. */
create or replace function public.guard_affiliate_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.affiliate_code_aliases l where l.code = new.code and l.affiliate_id <> new.id) then
    raise exception 'affiliate_code_taken' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_affiliate_code() from public, anon, authenticated;

create trigger affiliates_guard_code before insert or update of code on public.affiliates
  for each row execute function public.guard_affiliate_code();

/** Afiliado aprovado dono do código, atual ou antigo. Nulo quando ninguém aprovado tem o código. */
create or replace function public.approved_affiliate_by_code(p_code text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with wanted as (select lower(btrim(coalesce(p_code, ''))) as code)
  select a.id
  from wanted w
  join public.affiliates a on a.id = coalesce(
    (select x.id from public.affiliates x where x.code = w.code),
    (select l.affiliate_id from public.affiliate_code_aliases l where l.code = w.code)
  )
  where a.status = 'approved';
$$;

revoke all on function public.approved_affiliate_by_code(text) from public, anon, authenticated;

/** Código gerado no cadastro: também não pode ser o código antigo de alguém. */
create or replace function public.new_affiliate_code(p_name text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  base text := left(regexp_replace(lower(translate(split_part(btrim(p_name), ' ', 1), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ', 'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn')), '[^a-z0-9]', '', 'g'), 12);
  candidate text;
begin
  if char_length(base) < 2 then
    base := 'afiliado';
  end if;
  loop
    candidate := base || substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 3);
    exit when not exists (select 1 from public.affiliates a where a.code = candidate)
      and not exists (select 1 from public.affiliate_code_aliases l where l.code = candidate);
  end loop;
  return candidate;
end;
$$;

revoke all on function public.new_affiliate_code(text) from public, anon, authenticated;

/**
 * Troca o código do link. O código de agora vira apelido (continua valendo); voltar para um código antigo dele
 * mesmo é permitido. Erros: invalid_affiliate_code, affiliate_code_taken, affiliate_not_found.
 */
create or replace function public.apply_affiliate_code(p_affiliate_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := lower(btrim(coalesce(p_code, '')));
  current_code text;
begin
  if clean !~ '^[a-z0-9]{4,20}$' then
    raise exception 'invalid_affiliate_code' using errcode = 'P0001';
  end if;
  -- Duas trocas ao mesmo tempo não pegam o mesmo código (a conferência olha duas tabelas).
  perform pg_advisory_xact_lock(hashtext('affiliate_code'));
  select a.code into current_code from public.affiliates a where a.id = p_affiliate_id for update;
  if current_code is null then
    raise exception 'affiliate_not_found' using errcode = 'P0001';
  end if;
  if current_code = clean then
    return clean;
  end if;
  if exists (select 1 from public.affiliates a where a.code = clean and a.id <> p_affiliate_id)
     or exists (select 1 from public.affiliate_code_aliases l where l.code = clean and l.affiliate_id <> p_affiliate_id) then
    raise exception 'affiliate_code_taken' using errcode = 'P0001';
  end if;
  delete from public.affiliate_code_aliases l where l.code = clean;
  insert into public.affiliate_code_aliases (code, affiliate_id) values (current_code, p_affiliate_id)
    on conflict (code) do nothing;
  update public.affiliates set code = clean where id = p_affiliate_id;
  return clean;
end;
$$;

revoke all on function public.apply_affiliate_code(uuid, text) from public, anon, authenticated;

/** O Jota troca o código na ficha do afiliado. */
create or replace function public.admin_set_affiliate_code(p_affiliate_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('partners') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return public.apply_affiliate_code(p_affiliate_id, p_code);
end;
$$;

revoke all on function public.admin_set_affiliate_code(uuid, text) from public, anon;
grant execute on function public.admin_set_affiliate_code(uuid, text) to authenticated;

/** O afiliado aprovado troca o próprio código: até 3 trocas por dia (tentativa recusada não conta). */
create or replace function public.set_my_affiliate_code(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_approved_affiliate_id();
  clean text := lower(btrim(coalesce(p_code, '')));
begin
  if me is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if clean = (select a.code from public.affiliates a where a.id = me) then
    return clean;
  end if;
  if not public.rate_limit_allows('affiliate-code:' || me::text, 'a troca do código de afiliado', 3, interval '1 day') then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;
  return public.apply_affiliate_code(me, clean);
end;
$$;

revoke all on function public.set_my_affiliate_code(text) from public, anon;
grant execute on function public.set_my_affiliate_code(text) to authenticated;

/**
 * Visitante abriu um link de afiliado (código atual ou antigo). Devolve o id do clique, que o site guarda por
 * `link_days` e manda junto com o pedido. Código desconhecido, afiliado não aprovado ou programa desligado = nulo.
 */
create or replace function public.track_affiliate_click(p_code text, p_account_slug text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  program public.affiliate_program;
  owner uuid;
  click uuid;
begin
  select * into program from public.affiliate_program;
  if not program.enabled then
    return null;
  end if;
  owner := public.approved_affiliate_by_code(p_code);
  if owner is null then
    return null;
  end if;
  if not public.rate_limit_allows(public.rate_limit_key('affiliate-click', p_code), 'os links de afiliado', 120, interval '1 hour') then
    return null;
  end if;
  insert into public.affiliate_clicks (affiliate_id, account_id)
  values (owner, (select a.id from public.accounts a where a.slug = p_account_slug))
  returning id into click;
  return jsonb_build_object('click_id', click, 'link_days', program.link_days);
end;
$$;

revoke all on function public.track_affiliate_click(text, text) from public;
grant execute on function public.track_affiliate_click(text, text) to anon, authenticated;

/**
 * Mensagem do cliente no WhatsApp com "código: x" (atual ou antigo) de afiliado aprovado marca o contato como
 * indicação dele. Lê todos os "código ..." da mensagem e fica com o primeiro que é de alguém (a mensagem editável
 * pode ter a palavra "código" antes). Indicação mais nova vence; o mesmo afiliado não conta duas vezes no prazo.
 */
create or replace function public.whatsapp_mark_affiliate_referral()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_code text;
  owner uuid;
  contact public.whatsapp_contacts;
  days integer;
begin
  if new.direction <> 'in' then
    return null;
  end if;
  for found_code in
    select lower(m[1]) from regexp_matches(new.body, 'c[oó]digo[:\s]+([A-Za-z0-9]{4,20})', 'gi') as m
  loop
    owner := public.approved_affiliate_by_code(found_code);
    exit when owner is not null;
  end loop;
  if owner is null then
    return null;
  end if;
  select link_days into days from public.affiliate_program;
  select * into contact from public.whatsapp_contacts c where c.id = new.contact_id;
  if contact.affiliate_id = owner and contact.affiliate_referred_at > now() - make_interval(days => days) then
    return null;
  end if;
  update public.whatsapp_contacts set affiliate_id = owner, affiliate_referred_at = now() where id = new.contact_id;
  insert into public.affiliate_whatsapp_leads (affiliate_id, contact_id) values (owner, new.contact_id);
  return null;
end;
$$;

revoke all on function public.whatsapp_mark_affiliate_referral() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- B. Cupom de indicação (sem desconto)
-- ---------------------------------------------------------------------------

alter table public.coupons add column created_by_affiliate boolean not null default false;

-- Um cupom criado pelo próprio afiliado valendo por vez.
create unique index coupons_one_self_made_per_affiliate on public.coupons (affiliate_id)
  where created_by_affiliate and active;

-- 0% só em cupom de afiliado. Afiliado apagado: o cupom 0% é desativado antes (gatilho abaixo) e fica guardado.
-- A regra antiga nasceu sem nome na coluna (o Postgres chama de coupons_check): acha pelo texto e apaga.
do $$
declare
  old_check text;
begin
  for old_check in
    select c.conname from pg_constraint c
    where c.conrelid = 'public.coupons'::regclass and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%value >= 1%' and pg_get_constraintdef(c.oid) ilike '%value <= 90%'
  loop
    execute format('alter table public.coupons drop constraint %I', old_check);
  end loop;
end;
$$;
alter table public.coupons add constraint coupons_value_check check (
  (kind = 'percent' and value between 1 and 90)
  or (kind = 'fixed' and value between 100 and 10000000)
  or (kind = 'percent' and value = 0 and affiliate_balance_of is null and (affiliate_id is not null or not active))
);

create or replace function public.deactivate_referral_coupons()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.coupons set active = false where affiliate_id = old.id and value = 0 and kind = 'percent';
  return old;
end;
$$;

revoke all on function public.deactivate_referral_coupons() from public, anon, authenticated;

create trigger affiliates_deactivate_referral_coupons before delete on public.affiliates
  for each row execute function public.deactivate_referral_coupons();

/**
 * O afiliado aprovado sem cupom valendo cria o dele, sem desconto (a venda conta para ele). Até 3 por dia.
 * Erros: invalid_coupon_code, coupon_code_taken, coupon_exists, too_many_attempts.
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
  if exists (select 1 from public.coupons c where c.code = clean) then
    raise exception 'coupon_code_taken' using errcode = 'P0001';
  end if;
  if not public.rate_limit_allows('affiliate-coupon:' || me.id::text, 'o cupom do afiliado', 3, interval '1 day') then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;

  insert into public.coupons (code, kind, value, affiliate_id, created_by_affiliate, notes)
  values (clean, 'percent', 0, me.id, true, 'Cupom de indicação criado pelo afiliado no painel (sem desconto).')
  returning * into created;

  insert into public.notifications (kind, title, body, link)
  values (
    'news',
    'Cupom criado por afiliado',
    me.name || ' criou o cupom ' || created.code || ' (sem desconto, só para a venda contar para ele).',
    '/admin/parceiros/afiliados/' || me.id::text
  );

  return query select created.code, created.kind, created.value;
end;
$$;

revoke all on function public.create_my_affiliate_coupon(text) from public, anon;
grant execute on function public.create_my_affiliate_coupon(text) to authenticated;

-- ---------------------------------------------------------------------------
-- C. Mensagem do WhatsApp editável
-- ---------------------------------------------------------------------------

-- Nula = a mensagem padrão do site. A leitura pública do programa (anon) já cobre a coluna nova.
alter table public.affiliate_program
  add column whatsapp_message text check (
    whatsapp_message is null
    or (char_length(whatsapp_message) between 10 and 500 and whatsapp_message ~* 'c[oó]digo[:\s]+\{codigo\}')
  );

grant update (whatsapp_message) on public.affiliate_program to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270217120000', 'affiliate_custom_code')
on conflict do nothing;
