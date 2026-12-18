-- 18/12 (remessa): reserva de 1 hora para todo pedido (Pix e cartão, conta avulsa e carrinho), pedido da Lay.
-- extend_card_hold só estende quando falta menos de checkout_card_hold_minutes(); nunca encurta.
create or replace function public.checkout_hold_minutes()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 60;
$$;

revoke all on function public.checkout_hold_minutes() from public, anon, authenticated;
