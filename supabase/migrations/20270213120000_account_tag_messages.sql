-- Mensagem de cada tag na descrição da conta (chamado do Jota: "quando eu colocar em uma conta essa etiqueta, já vai
-- uma mensagem na descrição da conta"). Uma linha por tag, valendo para todas as contas que têm a tag, com as mesmas
-- chaves de account_tag_colors: "fixed:*" para Monetizada e Shop, "tag:<nome em minúsculas>" para as que ele cria.
-- A página da conta lê (anon); quem tem acesso a Contas grava. Apagar a tag apaga a mensagem dela também.

create table public.account_tag_messages (
  tag_key text primary key
    constraint account_tag_messages_key check (
      char_length(tag_key) <= 40
      and tag_key ~ '^(fixed:(monetized|shop-pilot|shop-full)|tag:\S(.*\S)?)$'
      and tag_key = lower(tag_key)
    ),
  message text not null constraint account_tag_messages_message check (char_length(btrim(message)) between 1 and 1000),
  updated_at timestamptz not null default now()
);

create trigger account_tag_messages_touch before update on public.account_tag_messages
  for each row execute function public.touch_updated_at();

alter table public.account_tag_messages enable row level security;

create policy "anyone reads tag messages" on public.account_tag_messages
  for select to anon, authenticated using (true);

create policy "accounts staff insert tag messages" on public.account_tag_messages
  for insert to authenticated with check ((select public.has_permission('accounts')));

create policy "accounts staff update tag messages" on public.account_tag_messages
  for update to authenticated
  using ((select public.has_permission('accounts'))) with check ((select public.has_permission('accounts')));

create policy "accounts staff delete tag messages" on public.account_tag_messages
  for delete to authenticated using ((select public.has_permission('accounts')));

revoke all on public.account_tag_messages from anon, authenticated;
grant select on public.account_tag_messages to anon, authenticated;
grant insert (tag_key, message), update (tag_key, message), delete on public.account_tag_messages to authenticated;

-- Mesmo corpo de 20270120120000_delete_account_tag, agora apagando também a mensagem da tag.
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
  delete from public.account_tag_messages m where m.tag_key = 'tag:' || target;
  return changed;
end;
$$;

revoke all on function public.delete_account_tag(text) from public, anon;
grant execute on function public.delete_account_tag(text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270213120000', 'account_tag_messages')
on conflict (version) do nothing;
