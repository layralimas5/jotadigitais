import type { SupportKind } from "./support-ticket";

/**
 * Ouvidoria do site (chamado do Jota "ideia de implementação"): o visitante manda uma ideia, um problema, um elogio
 * ou uma reclamação. O Jota lê no painel e decide o que vira chamado para a Layra.
 */
export const FEEDBACK_KINDS = ["idea", "problem", "praise", "complaint"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_KIND_LABEL: Record<FeedbackKind, string> = {
  idea: "Ideia",
  problem: "Problema no site",
  praise: "Elogio",
  complaint: "Reclamação",
};

/** Mesmos limites da tabela site_feedback. */
export const FEEDBACK_MESSAGE_MIN = 10;
export const FEEDBACK_MESSAGE_MAX = 1000;

/** Nova: ninguém leu ainda. Arquivada: sai da lista do dia a dia sem apagar. */
export const FEEDBACK_STATUSES = ["new", "read", "archived"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = { new: "Nova", read: "Lida", archived: "Arquivada" };

/**
 * Onde a mensagem fica na Ouvidoria da desenvolvedora (pedido da Layra em 11/12). Só vale para ela: a caixa do Jota
 * não muda. Excluída some da lista dela; arquivada vai para o filtro Arquivadas e pode voltar.
 */
export const DEVELOPER_SHELVES = ["inbox", "archived", "deleted"] as const;
export type DeveloperShelf = (typeof DEVELOPER_SHELVES)[number];

export interface SiteFeedbackData {
  kind: FeedbackKind;
  message: string;
  /** Opcional: sem nome e sem WhatsApp, a mensagem chega anônima. */
  name: string | null;
  /** Só os números, com DDD. Opcional: serve só para o Jota responder. */
  whatsapp: string | null;
}

export interface SiteFeedback extends SiteFeedbackData {
  id: string;
  status: FeedbackStatus;
  /** Chamado aberto para a Layra a partir desta mensagem. */
  ticketId: string | null;
  /** Quando o Jota encaminhou a mensagem para a desenvolvedora; nulo = não encaminhou. */
  forwardedAt: string | null;
  /** Quando o Jota pôs o elogio no site; nulo = só no painel. */
  publishedAt: string | null;
  /** Onde a mensagem fica na Ouvidoria da desenvolvedora. */
  developerShelf: DeveloperShelf;
  createdAt: string;
}

/** Elogio como o visitante vê: só o primeiro nome, nunca sobrenome nem WhatsApp. */
export interface PublicPraise {
  id: string;
  firstName: string | null;
  message: string;
}

/** Só elogio vai para o site (mesma regra da tabela site_feedback). */
export const canPublishFeedback = (feedback: Pick<SiteFeedback, "kind">): boolean => feedback.kind === "praise";

/** Nome que aparece no site: a primeira palavra do nome informado (mesma regra de `list_public_praise`). */
export function publicFirstNameOf(name: string | null): string | null {
  return name?.trim().split(/\s+/)[0] || null;
}

/**
 * Como a desenvolvedora lê a ouvidoria: a mensagem inteira e, de quem escreveu, só o primeiro nome. O contato do
 * cliente fica com o Jota.
 */
export const withoutContact = (feedback: SiteFeedback): SiteFeedback => ({
  ...feedback,
  name: publicFirstNameOf(feedback.name),
  whatsapp: null,
});

/** Assinatura do elogio no site; sem nome, assina como cliente. */
export const praiseAuthorOf = (firstName: string | null): string => firstName ?? "Cliente";

export const isFeedbackKind = (value: unknown): value is FeedbackKind => (FEEDBACK_KINDS as readonly unknown[]).includes(value);
export const isFeedbackStatus = (value: unknown): value is FeedbackStatus => (FEEDBACK_STATUSES as readonly unknown[]).includes(value);

const SUPPORT_KIND_OF: Record<FeedbackKind, SupportKind> = {
  idea: "improvement",
  problem: "problem",
  praise: "improvement",
  complaint: "problem",
};

const TITLE_EXCERPT = 70;

function excerpt(message: string): string {
  const flat = message.replace(/\s+/g, " ").trim();
  return flat.length <= TITLE_EXCERPT ? flat : `${flat.slice(0, TITLE_EXCERPT - 1).trimEnd()}…`;
}

export interface FeedbackTicketDraft {
  title: string;
  description: string;
  kind: SupportKind;
}

/** Encaminhada pelo Jota e ainda sem chamado: é o que espera a desenvolvedora no painel dela. */
export const awaitsDeveloper = (feedback: Pick<SiteFeedback, "forwardedAt" | "ticketId" | "developerShelf">): boolean =>
  feedback.forwardedAt !== null && feedback.ticketId === null && feedback.developerShelf === "inbox";

/**
 * Rascunho do chamado que a desenvolvedora abre a partir de uma mensagem da ouvidoria. Leva só a mensagem: nome e
 * WhatsApp de quem escreveu ficam com o Jota.
 */
export function ticketDraftOf(feedback: Pick<SiteFeedback, "kind" | "message" | "createdAt" | "forwardedAt">): FeedbackTicketDraft {
  const day = new Date(feedback.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const origin = feedback.forwardedAt ? `Veio da ouvidoria do site em ${day}, encaminhada pelo Jota.` : `Veio da ouvidoria do site em ${day}.`;
  return {
    title: `Ouvidoria (${FEEDBACK_KIND_LABEL[feedback.kind].toLowerCase()}): ${excerpt(feedback.message)}`,
    description: `${feedback.message.trim()}\n\n${origin}`,
    kind: SUPPORT_KIND_OF[feedback.kind],
  };
}
