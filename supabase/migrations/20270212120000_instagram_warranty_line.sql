-- Chamado do Jota "Termos para instagram ser diferente": na entrega de conta do Instagram vai a regra da garantia
-- (deixar a conta parada durante os dias de garantia). Frase editável em WhatsApp > Mensagens, chave
-- instagram_warranty_line. Sem linha salva, o painel e a função whatsapp-send usam o texto padrão.
--
-- Colar ANTES do push: salvar os modelos faz upsert de todas as chaves, e sem esta chave no check o salvamento falha.

alter table public.message_templates drop constraint message_templates_key_check;

alter table public.message_templates add constraint message_templates_key_check
  check (key in ('order_received', 'payment_confirmed', 'order_delivered', 'crm_follow_up', 'customer_hello', 'account_offer', 'community_post', 'device_line', 'backup_codes_line', 'loyalty_credit', 'instagram_warranty_line'));

insert into supabase_migrations.schema_migrations (version, name) values ('20270212120000', 'instagram_warranty_line') on conflict do nothing;
