/**
 * Quem anunciou a conta e trava de edição para o ajudante.
 *
 * Chamado do Jota (08/12): ver quem da equipe anunciou cada conta, e conta anunciada não pode mais ser
 * mexida por quem anunciou. Só o admin (e a desenvolvedora) edita ou apaga conta que já existe.
 *
 * - created_by / created_by_name: gravados pelo banco no cadastro, nunca pelo painel. O nome fica copiado
 *   na conta para continuar aparecendo depois que o usuário for removido.
 * - Ajudante em conta já cadastrada: só passa a troca de status (vendida, reservada, disponível), que os
 *   pedidos também fazem em nome dele. Qualquer outro campo e o apagar são recusados.
 * - Contas de antes desta migration ficam sem autor.
 */

alter table public.accounts
  add column created_by uuid references auth.users (id) on delete set null,
  add column created_by_name text check (created_by_name is null or char_length(created_by_name) <= 120);

create index accounts_created_by_idx on public.accounts (created_by) where created_by is not null;

comment on column public.accounts.created_by is 'Quem cadastrou (anunciou) a conta no painel. Nulo nas contas antigas.';
comment on column public.accounts.created_by_name is 'Nome de quem anunciou, copiado na hora do cadastro.';

-- O visitante do site não lê essas colunas: a chave anon tem grant coluna a coluna e elas ficam de fora.

create or replace function public.stamp_account_announcer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.created_by := auth.uid();
  new.created_by_name := null;
  if new.created_by is not null then
    select coalesce(nullif(btrim(a.name), ''), split_part(u.email, '@', 1))
      into new.created_by_name
    from auth.users u
    left join public.admin_users a on a.user_id = u.id
    where u.id = new.created_by;
  end if;
  return new;
end;
$$;

revoke all on function public.stamp_account_announcer() from public, anon, authenticated;

create trigger accounts_stamp_announcer before insert on public.accounts
  for each row execute function public.stamp_account_announcer();

create or replace function public.guard_announced_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_helper boolean;
  -- O que o ajudante ainda pode mudar numa conta que já existe.
  free_columns constant text[] := array['status', 'reserved_until', 'updated_at'];
begin
  select exists (select 1 from public.admin_users a where a.user_id = auth.uid() and a.role = 'helper') into is_helper;

  if tg_op = 'DELETE' then
    if is_helper then
      raise exception 'Conta já anunciada: só o admin pode apagar.' using errcode = '42501';
    end if;
    return old;
  end if;

  -- O autor da conta não muda depois do cadastro, para ninguém. Só esvazia quando o usuário é removido
  -- (a chave estrangeira zera created_by); o nome copiado continua.
  if new.created_by is not null then
    new.created_by := old.created_by;
  end if;
  new.created_by_name := old.created_by_name;

  if is_helper and (to_jsonb(new) - free_columns) is distinct from (to_jsonb(old) - free_columns) then
    raise exception 'Conta já anunciada: só o admin pode editar.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_announced_account() from public, anon, authenticated;

create trigger accounts_guard_announced before update or delete on public.accounts
  for each row execute function public.guard_announced_account();
