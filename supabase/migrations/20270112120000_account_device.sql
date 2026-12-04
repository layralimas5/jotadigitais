-- Aparelho em que a conta está logada (chamado "Anunciar modelo do celular"). O Jota marca iPhone ou Android na
-- ficha da conta e a mensagem de entrega leva a linha de confirmação sozinha. Nulo = não informado.

alter table public.accounts
  add column device text
    constraint accounts_device check (device is null or device in ('iphone', 'android'));

-- Só o painel lê (ACCOUNT_COLUMNS): a vitrine não pede a coluna, então o anon fica sem grant.
