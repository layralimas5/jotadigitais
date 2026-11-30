import { z } from "zod";
import { REACTION_EMOJIS } from "@/domain/reaction";
import type { AdminDeps } from "./admin-use-cases";
import { parseOrThrow } from "./schemas";

const reactionSchema = z.object({
  messageId: z.string().min(1, "Mensagem inválida."),
  emoji: z.enum(REACTION_EMOJIS).nullable(),
});

/** Curtir uma resposta de chamado; `emoji` nulo tira a curtida. */
export function reactToSupportReply(deps: AdminDeps, raw: unknown): Promise<void> {
  const { messageId, emoji } = parseOrThrow(reactionSchema, raw);
  return deps.support.react(messageId, emoji);
}

/** Curtir uma mensagem do chat da Lay com o Jota; `emoji` nulo tira a curtida. */
export function reactToStaffChatMessage(deps: AdminDeps, raw: unknown): Promise<void> {
  const { messageId, emoji } = parseOrThrow(reactionSchema, raw);
  return deps.chat.react(messageId, emoji);
}
