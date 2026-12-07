-- Link exclusivo de uma conta (chamado "liberar uma conta específica do estoque pra um cliente"): com a vitrine
-- fechada (ou o tipo fora do site), quem recebe o link vê e compra só aquela conta. Um link por conta; gerar de novo
-- troca o código e o link antigo para de funcionar.

create table public.account_release_links (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  code text not null unique default replace(gen_random_uuid()::text, '-', '') check (code ~ '^[0-9a-f]{32}$'),
  created_at timestamptz not null default now()
);

alter table public.account_release_links enable row level security;

create policy "release links staff read" on public.account_release_links
  for select to authenticated using ((select public.has_permission('accounts')));
create policy "release links staff insert" on public.account_release_links
  for insert to authenticated with check ((select public.has_permission('accounts')));
create policy "release links staff delete" on public.account_release_links
  for delete to authenticated using ((select public.has_permission('accounts')));

revoke all on public.account_release_links from anon;
grant select, insert, delete on public.account_release_links to authenticated;

-- O site só pergunta se o código vale para a conta: o código das outras contas nunca sai do banco.
create or replace function public.account_release_valid(p_slug text, p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.account_release_links l
    join public.accounts a on a.id = l.account_id
    where a.slug = p_slug and l.code = p_code and a.status <> 'sold'
  );
$$;

revoke all on function public.account_release_valid(text, text) from public;
grant execute on function public.account_release_valid(text, text) to anon, authenticated;
