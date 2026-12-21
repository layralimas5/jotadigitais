-- Chamado do Jota "criar a lixeira do site pra gente economizar nos dados" (18/12):
-- 1. Lixeira na aba Armazenamento: lista as fotos de conta que nenhuma conta usa mais (conta apagada ou foto trocada)
--    para o painel apagar. Em 21/12 eram 365 fotos, 20 MB, de 1.120 na pasta.
-- 2. O histórico de execuções do agendador (pg_cron) guardava tudo desde novembro: 86 mil linhas, um terço do banco.
--    Agora guarda 7 dias.

/**
 * Fotos da pasta accounts/ que nenhuma conta cita (em 21/12 só a tabela accounts guardava esses caminhos). Fica de fora
 * o que subiu há menos de um dia: a foto de uma conta que está sendo cadastrada ainda não foi salva na ficha.
 */
create or replace function public.unused_media_files()
returns table (name text, bytes bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_admin_role() is null or public.current_admin_role() not in ('admin', 'developer') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
    with refs as (select coalesce(string_agg(a::text, ' '), '') as text from public.accounts a)
    select o.name, coalesce((o.metadata ->> 'size')::bigint, 0)
    from storage.objects o
    cross join refs r
    where o.bucket_id = 'media'
      and o.name like 'accounts/%'
      and o.created_at < now() - interval '1 day'
      and position(o.name in r.text) = 0
    order by o.created_at;
end;
$$;

revoke all on function public.unused_media_files() from public, anon;
grant execute on function public.unused_media_files() to authenticated;

-- Todo dia às 4h15 de Brasília.
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'limpar-historico-agendador',
      '15 7 * * *',
      $cmd$delete from cron.job_run_details where end_time < now() - interval '7 days'$cmd$
    );
  end if;
end;
$do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270224120000', 'storage_trash')
on conflict (version) do nothing;
