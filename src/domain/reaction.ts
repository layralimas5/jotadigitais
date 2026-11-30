import type { AdminRole } from "./admin-user";

/** Reações rápidas das conversas, as mesmas do banco (check em support_reply_reactions e staff_chat_reactions). */
export const REACTION_EMOJIS = ["❤️", "👍", "😂", "😮", "😢", "🙏"] as const;

export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

/** Quem reagiu e com o quê. Cada pessoa tem no máximo uma reação por mensagem. */
export interface MessageReaction {
  emoji: ReactionEmoji;
  role: AdminRole;
  name: string | null;
}

export interface ReactionGroup {
  emoji: ReactionEmoji;
  people: string[];
  mine: boolean;
}

export const isReactionEmoji = (value: unknown): value is ReactionEmoji => REACTION_EMOJIS.some((emoji) => emoji === value);

export const reactionOf = (reactions: readonly MessageReaction[], role: AdminRole): ReactionEmoji | null =>
  reactions.find((reaction) => reaction.role === role)?.emoji ?? null;

/** Tocar no emoji que já é seu tira a reação; outro emoji troca. */
export const nextReaction = (current: ReactionEmoji | null, picked: ReactionEmoji): ReactionEmoji | null => (current === picked ? null : picked);

/** Troca (ou tira) a reação de quem está vendo, sem esperar o servidor. */
export function withReaction(reactions: readonly MessageReaction[], role: AdminRole, name: string | null, emoji: ReactionEmoji | null): MessageReaction[] {
  const others = reactions.filter((reaction) => reaction.role !== role);
  return emoji ? [...others, { emoji, role, name }] : others;
}

/** Reações agrupadas por emoji, na ordem da barra de reações. */
export function groupReactions(reactions: readonly MessageReaction[], role: AdminRole, nameOf: (reaction: MessageReaction) => string): ReactionGroup[] {
  return REACTION_EMOJIS.flatMap((emoji) => {
    const matching = reactions.filter((reaction) => reaction.emoji === emoji);
    return matching.length ? [{ emoji, people: matching.map(nameOf), mine: matching.some((reaction) => reaction.role === role) }] : [];
  });
}
