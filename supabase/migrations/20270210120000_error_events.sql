-- Aba Auditoria do painel da desenvolvedora (pedido da Layra em 11/12): onde o sistema está dando erro, dia a dia.
-- Grava os erros que acontecem no navegador (site e painel) e nas funções do servidor (pagamentos).
-- Só a desenvolvedora lê. O primeiro erro de cada tipo no dia vira aviso no celular dela (no máximo 20 por dia).
-- Os registros com mais de 60 dias são apagados sozinhos.

create table public.error_events (
  id bigint generated always as identity primary key,
  source text not null check (source in ('site', 'panel', 'server')),
  area text not null check (char_length(area) between 1 and 60),
  message text not null check (char_length(message) between 1 and 500),
  detail text check (detail is null or char_length(detail) <= 4000),
  path text check (path is null or char_length(path) <= 300),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  fingerprint text not null,
  created_at timestamptz not null default now()
);

create index error_events_created_at_idx on public.error_events (created_at desc);
create index error_events_fingerprint_idx on public.error_events (fingerprint, created_at desc);

alter table public.error_events enable row level security;

create policy "developer reads error events" on public.error_events
  for select to authenticated
  using ((select public.current_admin_role()) = 'developer');

/** Mesmo erro com números diferentes (ids, códigos, tempos) cai no mesmo grupo. */
create or replace function public.error_fingerprint(p_source text, p_area text, p_message text)
returns text
language sql
immutable
set search_path = ''
as $$
  select md5(p_source || '|' || p_area || '|' || regexp_replace(lower(p_message), '[0-9a-f]{8}-[0-9a-f-]{27,}|\d+', '#', 'g'));
$$;

revoke all on function public.error_fingerprint(text, text, text) from public, anon, authenticated;

create or replace function public.fill_error_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.fingerprint := public.error_fingerprint(new.source, new.area, new.message);
  return new;
end;
$$;

revoke all on function public.fill_error_event() from public, anon, authenticated;

create trigger error_events_fill before insert on public.error_events
  for each row execute function public.fill_error_event();

/** Primeiro erro do tipo no dia (horário de Brasília): avisa a desenvolvedora. Limpa o que passou de 60 dias. */
create or replace function public.notify_developer_on_error()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  day_start timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  source_label text := case new.source when 'site' then 'Site' when 'panel' then 'Painel' else 'Servidor' end;
begin
  if not exists (
    select 1 from public.error_events e
    where e.fingerprint = new.fingerprint and e.created_at >= day_start and e.id <> new.id
  ) and (
    select count(*) from public.notifications n
    where n.recipient_role = 'developer' and n.link = '/admin/auditoria' and n.created_at >= day_start
  ) < 20 then
    insert into public.notifications (kind, title, body, link, recipient_role)
    values ('support', left('Erro no ' || lower(source_label) || ': ' || new.message, 120), new.path, '/admin/auditoria', 'developer');
  end if;

  if random() < 0.02 then
    delete from public.error_events where created_at < now() - interval '60 days';
  end if;
  return null;
end;
$$;

revoke all on function public.notify_developer_on_error() from public, anon, authenticated;

create trigger error_events_notify after insert on public.error_events
  for each row execute function public.notify_developer_on_error();

/**
 * Grava um erro com limite: o mesmo erro no máximo 20 vezes por hora e 300 erros por hora no total.
 * Passou disso, descarta sem reclamar (quem chamou não deve tentar de novo).
 */
create or replace function public.record_error_event(p_source text, p_area text, p_message text, p_detail text, p_path text, p_user_agent text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_area text := left(coalesce(nullif(btrim(p_area), ''), 'geral'), 60);
  clean_message text := left(btrim(coalesce(p_message, '')), 500);
  print text;
begin
  if p_source not in ('site', 'panel', 'server') or clean_message = '' then
    return;
  end if;
  print := public.error_fingerprint(p_source, clean_area, clean_message);
  if (select count(*) from public.error_events where fingerprint = print and created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.error_events where created_at > now() - interval '1 hour') >= 300 then
    return;
  end if;

  insert into public.error_events (source, area, message, detail, path, user_agent)
  values (p_source, clean_area, clean_message, left(p_detail, 4000), left(p_path, 300), left(p_user_agent, 300));
end;
$$;

revoke all on function public.record_error_event(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.record_error_event(text, text, text, text, text, text) to service_role;

/** Erro do navegador (site ou painel): qualquer visitante grava, com o limite acima. */
create or replace function public.log_client_error(p_source text, p_area text, p_message text, p_detail text, p_path text, p_user_agent text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_source not in ('site', 'panel') then
    return;
  end if;
  perform public.record_error_event(p_source, p_area, p_message, p_detail, p_path, p_user_agent);
end;
$$;

revoke all on function public.log_client_error(text, text, text, text, text, text) from public;
grant execute on function public.log_client_error(text, text, text, text, text, text) to anon, authenticated;
