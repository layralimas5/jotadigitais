-- PC como aparelho da conta (chamado "Anunciar modelo do celular": "agora tem como colocar PC né?").
-- Algumas contas ficam logadas no computador; a mensagem de entrega passa a poder dizer isso.

alter table public.accounts drop constraint accounts_device;

alter table public.accounts add constraint accounts_device
  check (device is null or device in ('iphone', 'android', 'pc'));
