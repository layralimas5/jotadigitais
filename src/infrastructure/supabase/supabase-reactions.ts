import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isReactionEmoji, type MessageReaction, type ReactionEmoji } from "@/domain/reaction";
import { fail } from "./supabase-repositories";

/** Embutido na mensagem: `reactions:<tabela>(${REACTION_COLUMNS})`. */
export const REACTION_COLUMNS = "emoji, user:admin_users(name, role)";

export const reactionRowSchema = z.object({
  emoji: z.string(),
  user: z.object({ name: z.string().nullable(), role: z.enum(["admin", "developer", "helper"]) }).nullable(),
});

/** Reação de usuário removido ou com emoji fora do pacote atual some da tela. */
export function toReactions(rows: readonly z.infer<typeof reactionRowSchema>[]): MessageReaction[] {
  return rows.flatMap((row) => (row.user && isReactionEmoji(row.emoji) ? [{ emoji: row.emoji, role: row.user.role, name: row.user.name }] : []));
}

interface ReactionTable {
  table: "support_reply_reactions" | "staff_chat_reactions";
  column: "reply_id" | "message_id";
}

/** Uma reação por pessoa: apaga a de quem está logado (o RLS só deixa apagar a própria) e grava a nova, se houver. */
export async function replaceReaction(client: SupabaseClient, { table, column }: ReactionTable, messageId: string, emoji: ReactionEmoji | null): Promise<void> {
  const removed = await client.from(table).delete().eq(column, messageId);
  if (removed.error) fail(removed.error);
  if (!emoji) return;
  const added = await client.from(table).insert({ [column]: messageId, emoji });
  if (added.error) fail(added.error);
}

