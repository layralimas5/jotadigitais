import { SUPPORT_KINDS, type SupportKind } from "@/domain/support-ticket";
import { ticketDraftOf, type SiteFeedback } from "@/domain/site-feedback";

/** O que a Ouvidoria manda para a tela "Novo chamado" quando a desenvolvedora toca em "Tornar chamado". */
export interface FeedbackForward {
  feedbackId: string;
  title: string;
  description: string;
  kind: SupportKind;
}

export const forwardStateOf = (feedback: SiteFeedback): { fromFeedback: FeedbackForward } => ({
  fromFeedback: { feedbackId: feedback.id, ...ticketDraftOf(feedback) },
});

const isText = (value: unknown): value is string => typeof value === "string";
const isSupportKind = (value: unknown): value is SupportKind => (SUPPORT_KINDS as readonly unknown[]).includes(value);

/** O estado da navegação vem como `unknown` (e some ao recarregar a página): confere antes de usar. */
export function readFeedbackForward(state: unknown): FeedbackForward | null {
  if (typeof state !== "object" || state === null || !("fromFeedback" in state)) return null;
  const value: unknown = state.fromFeedback;
  if (typeof value !== "object" || value === null) return null;
  const { feedbackId, title, description, kind } = value as Record<string, unknown>;
  if (!isText(feedbackId) || !isText(title) || !isText(description) || !isSupportKind(kind)) return null;
  return { feedbackId, title, description, kind };
}
