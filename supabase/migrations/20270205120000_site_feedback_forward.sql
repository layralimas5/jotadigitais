-- Encaminhar mensagem da ouvidoria para a desenvolvedora (pedido da Layra): o Jota toca em "Encaminhar para a
-- desenvolvedora" no card; a mensagem aparece num painel à parte na Ouvidoria dela, que decide se vira chamado.

alter table public.site_feedback add column forwarded_at timestamptz;

create index site_feedback_forwarded_idx on public.site_feedback (forwarded_at desc) where forwarded_at is not null;

/**
 * Encaminha a mensagem para a desenvolvedora (true) ou desfaz (false). Só quem cuida da ouvidoria (área Clientes).
 * A mensagem nova passa a lida. Na primeira vez, avisa a desenvolvedora no sininho, só com o começo da mensagem:
 * nome e WhatsApp de quem escreveu não vão no aviso.
 */
create or replace function public.forward_site_feedback(p_id uuid, p_forward boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  feedback public.site_feedback%rowtype;
begin
  if not public.has_permission('customers') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select * into feedback from public.site_feedback where id = p_id for update;
  if not found then
    raise exception 'feedback_not_found' using errcode = 'P0002';
  end if;

  if not p_forward then
    update public.site_feedback set forwarded_at = null where id = p_id;
    return;
  end if;
  if feedback.forwarded_at is not null then
    return;
  end if;

  update public.site_feedback
  set forwarded_at = now(), status = case when status = 'new' then 'read' else status end
  where id = p_id;

  insert into public.notifications (kind, title, body, link, recipient_role)
  values ('support', 'Jota encaminhou uma mensagem da ouvidoria', left(feedback.message, 200), '/admin/ouvidoria', 'developer');
end;
$$;

revoke all on function public.forward_site_feedback(uuid, boolean) from public;
grant execute on function public.forward_site_feedback(uuid, boolean) to authenticated;
