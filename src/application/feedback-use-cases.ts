import type { AdminRole } from "@/domain/admin-user";
import type { DeveloperShelf, FeedbackStatus, SiteFeedback } from "@/domain/site-feedback";
import type { SupportUpload } from "@/domain/support-ticket";
import type { AdminDeps } from "./admin-use-cases";
import { openSupportTicket, type SupportNotifyOption } from "./support-use-cases";

/** Ouvidoria no painel: as mensagens que chegaram pelo site, da mais nova para a mais antiga. */
export function listSiteFeedback(deps: AdminDeps): Promise<SiteFeedback[]> {
  return deps.siteFeedback.listAll();
}

export function setSiteFeedbackStatus(deps: AdminDeps, id: string, status: FeedbackStatus): Promise<void> {
  return deps.siteFeedback.setStatus(id, status);
}

/** "Encaminhar para a desenvolvedora": a mensagem aparece no painel dela, que decide se vira chamado. */
export function setSiteFeedbackForwarded(deps: AdminDeps, id: string, forwarded: boolean): Promise<void> {
  return deps.siteFeedback.setForwarded(id, forwarded);
}

export function setSiteFeedbackPublished(deps: AdminDeps, id: string, published: boolean): Promise<void> {
  return deps.siteFeedback.setPublished(id, published);
}

export function setDeveloperFeedbackShelf(deps: AdminDeps, id: string, shelf: DeveloperShelf): Promise<void> {
  return deps.siteFeedback.setDeveloperShelf(id, shelf);
}

export function removeSiteFeedback(deps: AdminDeps, id: string): Promise<void> {
  return deps.siteFeedback.remove(id);
}

/**
 * "Tornar chamado": abre o chamado e liga a mensagem a ele. A ligação é extra: se falhar, o chamado já foi
 * aberto e a tela avisa à parte, como no aviso do sininho.
 */
export async function openTicketFromFeedback(
  deps: AdminDeps,
  role: AdminRole,
  feedbackId: string,
  raw: unknown,
  uploads: readonly SupportUpload[] = [],
  option: SupportNotifyOption = {},
) {
  const opened = await openSupportTicket(deps, role, raw, uploads, option);
  try {
    await deps.siteFeedback.linkTicket(feedbackId, opened.saved.id);
    return { ...opened, linked: true };
  } catch (error) {
    console.error("Falha ao ligar a mensagem da ouvidoria ao chamado", error);
    return { ...opened, linked: false };
  }
}
