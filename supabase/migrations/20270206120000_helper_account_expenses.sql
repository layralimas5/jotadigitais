-- Chamado do Jota (09/12): o ajudante lança quanto foi gasto na conta que está anunciando, sem ver o financeiro.
--
-- - expenses.created_by: quem lançou, gravado pelo banco. Nulo nas despesas antigas.
-- - Ajudante com a área Contas, sem a Financeiro: lança gasto só em conta que ele mesmo anunciou e lê só o que ele
--   lançou. Não edita nem apaga. Receitas, vendas e as outras despesas continuam fechadas.
-- - As políticas da área Financeiro não mudam; estas somam a elas.

alter table public.expenses add column created_by uuid references auth.users (id) on delete set null;
alter table public.expenses alter column created_by set default auth.uid();

create index expenses_created_by_idx on public.expenses (created_by) where created_by is not null;

comment on column public.expenses.created_by is 'Quem lançou a despesa. Nulo nas antigas.';

-- 'other' é a categoria do gasto lançado pela ficha da conta (ACCOUNT_EXPENSE_CATEGORY). Deixa de fora o reembolso,
-- que também é ligado à conta e mostraria o valor da venda.
create policy "expenses announcer insert" on public.expenses
  for insert to authenticated with check (
    (select public.has_permission('accounts'))
    and created_by = (select auth.uid())
    and category = 'other'
    and exists (select 1 from public.accounts a where a.id = account_id and a.created_by = (select auth.uid()))
  );

create policy "expenses announcer read" on public.expenses
  for select to authenticated using (
    (select public.has_permission('accounts'))
    and created_by = (select auth.uid())
    and category = 'other'
    and account_id is not null
  );
