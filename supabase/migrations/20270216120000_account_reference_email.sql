-- Chamado do Jota (ce902587): e-mail de conferência na ficha da conta. É o e-mail vinculado à conta, anotado só para
-- saber qual é: nunca aparece no site e, na entrega, vai com o aviso de que não é para entrar nele.
--
-- Fica no login do perfil (account_profile_logins), com as mesmas proteções da senha e dos códigos reserva
-- (20270207120000_profile_backup_codes): RLS da permissão E-mails, visitante sem acesso à tabela, o texto entra por
-- `reference_email`, o gatilho guarda só a versão cifrada e quem pode ver lê por profile_reference_email_plain
-- (o Jota e o ajudante com E-mails; a desenvolvedora recebe nulo).
--
-- Colar ANTES do push: salvar os modelos faz upsert de todas as chaves, e sem reference_email_line no check o
-- salvamento falha.

alter table public.account_profile_logins
  add column reference_email text,
  add column reference_email_encrypted bytea;

comment on column public.account_profile_logins.reference_email is 'Entrada do e-mail de conferência. Sempre nula: o gatilho guarda só a versão cifrada.';
comment on column public.account_profile_logins.reference_email_encrypted is 'E-mail vinculado à conta, só para conferência (não é para entrar nele).';

-- O check da coluna não serve aqui: o gatilho esvazia a coluna antes dele. A validação fica no próprio gatilho.
create or replace function public.encrypt_profile_reference_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  email text := lower(nullif(btrim(new.reference_email), ''));
begin
  if email is not null and (char_length(email) > 254 or email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'E-mail de conferência inválido.' using errcode = '23514';
  end if;
  new.reference_email_encrypted := case when email is null then null else public.encrypt_pii(email) end;
  new.reference_email := null;
  return new;
end;
$$;

revoke all on function public.encrypt_profile_reference_email() from public, anon, authenticated;

create trigger account_profile_logins_encrypt_reference_email before insert or update of reference_email on public.account_profile_logins
  for each row execute function public.encrypt_profile_reference_email();

create or replace function public.profile_reference_email_plain(l public.account_profile_logins)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.current_admin_role() = 'admin' or (public.current_admin_role() = 'helper' and public.has_permission('emails'))
      then public.decrypt_pii(l.reference_email_encrypted)
  end;
$$;

revoke all on function public.profile_reference_email_plain(public.account_profile_logins) from public, anon;
grant execute on function public.profile_reference_email_plain(public.account_profile_logins) to authenticated;

-- Entrega automática pelo WhatsApp: igual à versão de 20270119120000_order_refunds, mais o e-mail de conferência.
-- O tipo de retorno muda, então a função é recriada.
drop function public.whatsapp_delivery_items(uuid);

create function public.whatsapp_delivery_items(p_order_id uuid)
returns table (
  order_id uuid,
  code text,
  cart_code text,
  customer_name text,
  customer_whatsapp text,
  account_handle text,
  account_platform public.platform,
  total_cents integer,
  email text,
  email_password text,
  profile_username text,
  profile_password text,
  reference_email text
)
language sql
stable
security definer
set search_path = ''
as $$
  with target as (select o.id, o.cart_code from public.orders o where o.id = p_order_id)
  select
    o.id,
    o.code,
    o.cart_code,
    o.customer_name,
    o.customer_whatsapp,
    o.account_handle,
    o.account_platform,
    o.total_cents,
    e.email,
    public.decrypt_pii(e.password_encrypted),
    p.username,
    public.decrypt_pii(p.password_encrypted),
    public.decrypt_pii(p.reference_email_encrypted)
  from public.orders o
  join target t on o.id = t.id or (t.cart_code is not null and o.cart_code = t.cart_code)
  left join lateral (
    select ea.email, ea.password_encrypted
    from public.email_accounts ea
    where ea.account_id = o.account_id
    order by ea.updated_at desc
    limit 1
  ) e on true
  left join public.account_profile_logins p on p.account_id = o.account_id
  where o.status in ('paid', 'delivered') and o.refunded_at is null
  order by o.total_cents desc, o.code;
$$;

revoke all on function public.whatsapp_delivery_items(uuid) from public, anon, authenticated;
grant execute on function public.whatsapp_delivery_items(uuid) to service_role;

-- Aviso do e-mail de conferência na entrega: modelo editável em WhatsApp > Mensagens. Sem linha salva, o painel e a
-- função whatsapp-send usam o texto padrão.
alter table public.message_templates drop constraint message_templates_key_check;

alter table public.message_templates add constraint message_templates_key_check
  check (key in ('order_received', 'payment_confirmed', 'order_delivered', 'crm_follow_up', 'customer_hello', 'account_offer', 'community_post', 'device_line', 'backup_codes_line', 'loyalty_credit', 'instagram_warranty_line', 'reference_email_line'));

insert into supabase_migrations.schema_migrations (version, name) values ('20270216120000', 'account_reference_email') on conflict do nothing;
