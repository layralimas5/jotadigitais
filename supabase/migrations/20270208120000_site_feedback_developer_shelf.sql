-- Arquivar e excluir na Ouvidoria da desenvolvedora (pedido da Layra em 11/12). Vale só para a visão dela:
-- a caixa do Jota (nova, lida, arquivada, no site) e a própria mensagem não mudam. "Excluída" some da lista
-- dela de vez; "arquivada" vai para o filtro Arquivadas e pode voltar.

alter table public.site_feedback
  add column developer_shelf text not null default 'inbox'
  check (developer_shelf in ('inbox', 'archived', 'deleted'));

/** Muda onde a mensagem fica na Ouvidoria da desenvolvedora. Só ela. */
create or replace function public.set_developer_feedback_shelf(p_id uuid, p_shelf text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_admin_role() is distinct from 'developer' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_shelf not in ('inbox', 'archived', 'deleted') then
    raise exception 'invalid_shelf' using errcode = '22023';
  end if;

  update public.site_feedback set developer_shelf = p_shelf where id = p_id;
  if not found then
    raise exception 'feedback_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_developer_feedback_shelf(uuid, text) from public, anon;
grant execute on function public.set_developer_feedback_shelf(uuid, text) to authenticated;
