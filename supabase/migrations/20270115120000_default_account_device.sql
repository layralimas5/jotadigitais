-- Aparelho padrão das contas (chamado "Anunciar modelo do celular"): conta sem aparelho marcado na ficha usa o padrão
-- na mensagem de entrega, para a linha do aparelho sair sozinha sem marcar conta por conta.

alter table public.admin_preferences drop constraint admin_preferences_key_check;

alter table public.admin_preferences add constraint admin_preferences_key_check
  check (key in ('crm_stage_order', 'google_calendar', 'default_account_device'));
