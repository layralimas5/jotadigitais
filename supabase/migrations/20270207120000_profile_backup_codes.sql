-- Chamado do Jota (09/12): códigos reserva do Instagram na ficha da conta, com explicação editável que vai na entrega.
--
-- Mesmo esquema da senha do perfil (20261129120000_delivery_messages): o texto entra por `backup_codes` (um código por
-- linha), o gatilho guarda só a versão cifrada e quem pode ver a senha lê por profile_backup_codes_plain.

alter table public.account_profile_logins
  add column backup_codes text check (backup_codes is null or char_length(backup_codes) between 1 and 200),
  add column backup_codes_encrypted bytea;

create or replace function public.encrypt_profile_backup_codes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.backup_codes_encrypted := case when new.backup_codes is null then null else public.encrypt_pii(new.backup_codes) end;
  new.backup_codes := null;
  return new;
end;
$$;

revoke all on function public.encrypt_profile_backup_codes() from public, anon, authenticated;

create trigger account_profile_logins_encrypt_backup_codes before insert or update of backup_codes on public.account_profile_logins
  for each row execute function public.encrypt_profile_backup_codes();

-- O Jota e o ajudante com E-mails leem; a desenvolvedora não.
create or replace function public.profile_backup_codes_plain(l public.account_profile_logins)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.current_admin_role() = 'admin' or (public.current_admin_role() = 'helper' and public.has_permission('emails'))
      then public.decrypt_pii(l.backup_codes_encrypted)
  end;
$$;

revoke all on function public.profile_backup_codes_plain(public.account_profile_logins) from public, anon;
grant execute on function public.profile_backup_codes_plain(public.account_profile_logins) to authenticated;

-- Explicação dos códigos: modelo editável em WhatsApp > Mensagens. Sem linha salva, o painel usa o texto padrão.
alter table public.message_templates drop constraint message_templates_key_check;

alter table public.message_templates add constraint message_templates_key_check
  check (key in ('order_received', 'payment_confirmed', 'order_delivered', 'crm_follow_up', 'customer_hello', 'account_offer', 'community_post', 'device_line', 'backup_codes_line'));
