-- Frase do aparelho na entrega vira modelo editável (WhatsApp > Mensagens), a pedido do Jota no chamado
-- "Anunciar modelo do celular". Sem linha salva, o painel usa o texto padrão.

alter table public.message_templates drop constraint message_templates_key_check;

alter table public.message_templates add constraint message_templates_key_check
  check (key in ('order_received', 'payment_confirmed', 'order_delivered', 'crm_follow_up', 'customer_hello', 'account_offer', 'community_post', 'device_line'));
