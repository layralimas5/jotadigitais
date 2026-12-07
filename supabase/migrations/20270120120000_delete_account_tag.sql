-- Apagar uma tag criada pelo Jota (chamado "quero poder apagar isso aqui, não consigo apagar uma etiqueta").
-- A tag só existe enquanto alguma conta a usa: apagar tira de todas as contas de uma vez e some com a cor dela.
-- Shop e Monetizada não são tags guardadas aqui (vêm dos dados da conta), então não passam por esta função.

create or replace function public.delete_account_tag(p_tag text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  target text := lower(regexp_replace(btrim(coalesce(p_tag, '')), '\s+', ' ', 'g'));
  changed integer;
begin
  if not public.has_permission('accounts') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if target = '' then
    raise exception 'tag_required' using errcode = 'P0001';
  end if;

  update public.accounts a
    set tags = array(select t from unnest(a.tags) as t where lower(t) <> target)
    where exists (select 1 from unnest(a.tags) as t where lower(t) = target);
  get diagnostics changed = row_count;

  delete from public.account_tag_colors c where c.tag_key = 'tag:' || target;
  return changed;
end;
$$;

revoke all on function public.delete_account_tag(text) from public, anon;
grant execute on function public.delete_account_tag(text) to authenticated;
