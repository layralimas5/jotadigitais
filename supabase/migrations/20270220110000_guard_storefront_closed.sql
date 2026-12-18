-- Vitrine fechada = ninguém compra, nem com o site aberto antes de fechar (a trava do site era só visual).
-- Tipo escondido (Contas > Ajustar vitrine) também não vende, salvo conta com link exclusivo.
-- Painel (admin), funções do servidor (service_role) e SQL Editor seguem livres.
create or replace function public.guard_storefront_closed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  page jsonb;
  category text;
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  select content -> 'catalogPage' into page from public.site_content where id;
  if coalesce((page ->> 'closed')::boolean, false) then
    raise exception 'account_unavailable: storefront_closed' using errcode = 'P0001';
  end if;

  select public.account_stock_category(a) into category from public.accounts a where a.id = new.account_id;
  if category is not null
     and coalesce(page -> 'hiddenCategories', '[]'::jsonb) ? category
     and not exists (select 1 from public.account_release_links l where l.account_id = new.account_id) then
    raise exception 'account_unavailable: category_hidden' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_storefront_closed() from public, anon, authenticated;

drop trigger if exists orders_guard_storefront_closed on public.orders;
create trigger orders_guard_storefront_closed
  before insert on public.orders
  for each row execute function public.guard_storefront_closed();
