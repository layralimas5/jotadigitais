-- Painel lento em dia de remessa: a lista de chamados (todas as abas do painel, a cada 20 s e a cada troca de tela)
-- rodava can_see_support_ticket por linha aninhada (respostas, anexos, histórico...), ~1.500 vezes por carga.
-- Mesma regra de acesso, calculada uma vez por consulta.
alter policy "admins read support replies" on public.support_replies
  using ((select public.is_admin()) and ticket_id in (select t.id from public.support_tickets t where not t.internal or (select public.current_admin_role()) = 'developer'));
alter policy "admins read support attachments" on public.support_attachments
  using ((select public.is_admin()) and ticket_id in (select t.id from public.support_tickets t where not t.internal or (select public.current_admin_role()) = 'developer'));
alter policy "admins read support history" on public.support_status_events
  using ((select public.is_admin()) and ticket_id in (select t.id from public.support_tickets t where not t.internal or (select public.current_admin_role()) = 'developer'));
alter policy "admins read support views" on public.support_ticket_views
  using ((select public.is_admin()) and ticket_id in (select t.id from public.support_tickets t where not t.internal or (select public.current_admin_role()) = 'developer'));
alter policy "admins read support checklist" on public.support_checklist_items
  using ((select public.is_admin()) and ticket_id in (select t.id from public.support_tickets t where not t.internal or (select public.current_admin_role()) = 'developer'));
alter policy "admins read support nudges" on public.support_nudges
  using ((select public.is_admin()) and ticket_id in (select t.id from public.support_tickets t where not t.internal or (select public.current_admin_role()) = 'developer'));
alter policy "support reactions read" on public.support_reply_reactions
  using (reply_id in (select r.id from public.support_replies r));
alter policy "staff chat read" on public.staff_chat_messages
  using ((select public.current_admin_role()) = any (array['admin', 'developer']));
alter policy "staff chat reads read" on public.staff_chat_reads
  using ((select public.current_admin_role()) = any (array['admin', 'developer']));
alter policy "staff chat reactions read" on public.staff_chat_reactions
  using (coalesce((select public.current_admin_role()), '') = any (array['admin', 'developer']));
