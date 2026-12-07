-- Chamado "quero poder apagar isso aqui": o parceiro fornecedor (quem entrega contas para a loja vender e ganha uma
-- parte das vendas finalizadas delas) vira opcional. Os parceiros da loja hoje só indicam clientes, então o recurso
-- começa desligado e o Jota liga em Configurações quando quiser.
--
-- Desligado só esconde o campo "Parceiro" da ficha da conta e as colunas de fornecedor do painel. Nada é apagado:
-- accounts.partner_id, partners.commission_percent e a comissão das vendas finalizadas continuam iguais.
--
-- Fica na linha única de store_settings (id = true), com as outras configurações da loja. RLS e grants da tabela já
-- cobrem a coluna nova: qualquer um lê a linha (a flag não tem nada sensível) e só quem tem a área 'site' atualiza
-- (o admin e a desenvolvedora sempre têm; no painel, só o admin vê o interruptor).

alter table public.store_settings
  add column supplier_partners_enabled boolean not null default false;

comment on column public.store_settings.supplier_partners_enabled is
  'Parceiro fornecedor ligado no painel: campo Parceiro na ficha da conta e colunas de estoque e comissão em Parceiros.';
