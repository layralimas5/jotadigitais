-- Toda segunda, um card no painel do Jota pergunta quando chega a próxima remessa de contas e quando abre o carrinho
-- para os alunos (pedido da Layra em 11/12). A resposta dele aparece na aba Avisos do painel da desenvolvedora,
-- que também recebe o aviso no celular. Uma resposta por semana (a semana começa na segunda, horário de Brasília);
-- responder de novo na mesma semana troca a anterior.

create table public.restock_announcements (
  id uuid primary key default gen_random_uuid(),
  week_start date not null unique,
  next_batch_on date,
  cart_opens_on date,
  note text check (note is null or char_length(note) <= 500),
  answered_by uuid references auth.users (id) on delete set null,
  answered_at timestamptz not null default now()
);

alter table public.restock_announcements enable row level security;

create policy "staff reads restock announcements" on public.restock_announcements
  for select to authenticated
  using ((select public.current_admin_role()) in ('admin', 'developer'));

/** Segunda-feira da semana de hoje no horário de Brasília. */
create or replace function public.brazil_week_start()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('week', (now() at time zone 'America/Sao_Paulo'))::date;
$$;

revoke all on function public.brazil_week_start() from public, anon;
grant execute on function public.brazil_week_start() to authenticated;

/** Resposta do Jota ao card da segunda. Datas em branco valem "ainda não sei". */
create or replace function public.answer_restock_prompt(p_next_batch_on date, p_cart_opens_on date, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
  summary text;
begin
  if public.current_admin_role() is distinct from 'admin' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if clean_note is not null and char_length(clean_note) > 500 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;

  insert into public.restock_announcements (week_start, next_batch_on, cart_opens_on, note, answered_by, answered_at)
  values (public.brazil_week_start(), p_next_batch_on, p_cart_opens_on, clean_note, auth.uid(), now())
  on conflict (week_start) do update
    set next_batch_on = excluded.next_batch_on,
        cart_opens_on = excluded.cart_opens_on,
        note = excluded.note,
        answered_by = excluded.answered_by,
        answered_at = excluded.answered_at;

  summary := 'Remessa: ' || coalesce(to_char(p_next_batch_on, 'DD/MM'), 'ainda sem data')
    || ' · Carrinho dos alunos: ' || coalesce(to_char(p_cart_opens_on, 'DD/MM'), 'ainda sem data');

  insert into public.notifications (kind, title, body, link, recipient_role)
  values ('support', 'Jota respondeu o aviso da semana', left(summary || coalesce(' · ' || clean_note, ''), 500), '/admin/avisos', 'developer');
end;
$$;

revoke all on function public.answer_restock_prompt(date, date, text) from public, anon;
grant execute on function public.answer_restock_prompt(date, date, text) to authenticated;
