-- Curtir mensagem (reação) nas conversas do Suporte e no chat da Lay com o Jota.
-- Uma reação por pessoa em cada mensagem, como no WhatsApp: tocar de novo tira, outro emoji troca (apaga e grava de novo).
-- Id próprio (e não chave composta) para o PostgREST não tratar a tabela como ponte entre mensagem e usuário.

create table public.support_reply_reactions (
  id uuid primary key default gen_random_uuid(),
  reply_id uuid not null references public.support_replies (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.admin_users (user_id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '👍', '😂', '😮', '😢', '🙏')),
  created_at timestamptz not null default now(),
  unique (reply_id, user_id)
);

create index support_reply_reactions_user_idx on public.support_reply_reactions (user_id);

alter table public.support_reply_reactions enable row level security;

create policy "support reactions read" on public.support_reply_reactions
  for select to authenticated
  using (exists (select 1 from public.support_replies r where r.id = reply_id and public.can_see_support_ticket(r.ticket_id)));

create policy "support reactions write" on public.support_reply_reactions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.support_replies r where r.id = reply_id and public.can_see_support_ticket(r.ticket_id))
  );

create policy "support reactions remove" on public.support_reply_reactions
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.support_reply_reactions from anon, authenticated;
grant select, delete on public.support_reply_reactions to authenticated;
grant insert (reply_id, emoji) on public.support_reply_reactions to authenticated;

create table public.staff_chat_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.staff_chat_messages (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.admin_users (user_id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '👍', '😂', '😮', '😢', '🙏')),
  created_at timestamptz not null default now(),
  unique (message_id, user_id)
);

create index staff_chat_reactions_user_idx on public.staff_chat_reactions (user_id);

alter table public.staff_chat_reactions enable row level security;

create policy "staff chat reactions read" on public.staff_chat_reactions
  for select to authenticated
  using (coalesce(public.current_admin_role(), '') in ('admin', 'developer'));

create policy "staff chat reactions write" on public.staff_chat_reactions
  for insert to authenticated
  with check (coalesce(public.current_admin_role(), '') in ('admin', 'developer') and user_id = (select auth.uid()));

create policy "staff chat reactions remove" on public.staff_chat_reactions
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.staff_chat_reactions from anon, authenticated;
grant select, delete on public.staff_chat_reactions to authenticated;
grant insert (message_id, emoji) on public.staff_chat_reactions to authenticated;
