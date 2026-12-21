import { heldByOtherMessage, minutesUntil } from "./checkout-hold";

export class AccountNotFoundError extends Error {
  constructor(slug: string) {
    super(`Conta "${slug}" não encontrada.`);
    this.name = "AccountNotFoundError";
  }
}

export class AccountUnavailableError extends Error {
  constructor(handle?: string) {
    super(handle ? `A conta ${handle} não está mais disponível.` : "Esta conta não está mais disponível.");
    this.name = "AccountUnavailableError";
  }
}

/** No "Finalizar": a conta está guardada para outra pessoa que entrou no checkout antes (pré-reserva) até `until`. */
export class InvalidAccountSwapError extends Error {
  constructor() {
    super("Essa conta não tem venda para trocar. Escolha uma conta que já foi vendida.");
    this.name = "InvalidAccountSwapError";
  }
}

export class AccountHeldError extends Error {
  constructor(
    readonly handle: string | null,
    readonly until: string,
  ) {
    super(heldByOtherMessage(handle ? [handle] : [], minutesUntil(until)));
    this.name = "AccountHeldError";
  }
}

export class OrderNotFoundError extends Error {
  constructor(code: string) {
    super(`Pedido ${code} não encontrado.`);
    this.name = "OrderNotFoundError";
  }
}

export class TooManyOpenOrdersError extends Error {
  constructor() {
    super("Você já tem pedidos aguardando pagamento. Conclua um deles ou fale com o suporte.");
    this.name = "TooManyOpenOrdersError";
  }
}

export class SlugTakenError extends Error {
  constructor(slug: string) {
    super(`Já existe uma conta com o endereço "${slug}". Escolha outro.`);
    this.name = "SlugTakenError";
  }
}

export class InvalidTransitionError extends Error {
  constructor() {
    super("Essa mudança de status não é permitida para o pedido.");
    this.name = "InvalidTransitionError";
  }
}

export class LeadNotFoundError extends Error {
  constructor() {
    super("Este contato não existe mais. Ele pode ter sido apagado.");
    this.name = "LeadNotFoundError";
  }
}

export class CustomerNotFoundError extends Error {
  constructor() {
    super("Este cadastro não existe mais. Ele pode ter sido apagado.");
    this.name = "CustomerNotFoundError";
  }
}

export class CustomerEmailTakenError extends Error {
  constructor(email: string) {
    super(`Já existe um cliente cadastrado com o e-mail ${email}.`);
    this.name = "CustomerEmailTakenError";
  }
}

export class RevenueNotFoundError extends Error {
  constructor() {
    super("Esta receita não existe mais. Ela pode ter sido apagada.");
    this.name = "RevenueNotFoundError";
  }
}

export class ExpenseNotFoundError extends Error {
  constructor() {
    super("Esta despesa não existe mais. Ela pode ter sido apagada.");
    this.name = "ExpenseNotFoundError";
  }
}

export class PartnerNotFoundError extends Error {
  constructor() {
    super("Este parceiro não existe mais. Ele pode ter sido apagado.");
    this.name = "PartnerNotFoundError";
  }
}

export class NoReferralPayoutDueError extends Error {
  constructor() {
    super("Este parceiro ainda não completou os pontos de um pagamento. Atualize a página para ver os pontos de agora.");
    this.name = "NoReferralPayoutDueError";
  }
}

export class EmailAccountNotFoundError extends Error {
  constructor() {
    super("Este e-mail não existe mais. Ele pode ter sido apagado.");
    this.name = "EmailAccountNotFoundError";
  }
}

export class EmailAccountTakenError extends Error {
  constructor(email: string) {
    super(`O e-mail ${email} já está salvo. Abra o cadastro dele para editar.`);
    this.name = "EmailAccountTakenError";
  }
}

export class AdminUserEmailTakenError extends Error {
  constructor(email: string) {
    super(`Já existe um usuário com o e-mail ${email}.`);
    this.name = "AdminUserEmailTakenError";
  }
}

export class CannotRemoveAdminUserError extends Error {
  constructor(reason: "self" | "last") {
    super(
      reason === "self"
        ? "Você não pode tirar o seu próprio acesso. Peça para outro usuário fazer isso."
        : "O sistema precisa de pelo menos um usuário com acesso.",
    );
    this.name = "CannotRemoveAdminUserError";
  }
}

const CHANGE_ACCESS_MESSAGE: Record<"self" | "developer" | "last", string> = {
  self: "Você não pode mudar o seu próprio acesso. Peça para outro admin fazer isso.",
  developer: "O acesso da desenvolvedora não muda por aqui.",
  last: "O sistema precisa de pelo menos um admin. Promova outra pessoa antes.",
};

export class CannotChangeAccessError extends Error {
  constructor(reason: "self" | "developer" | "last") {
    super(CHANGE_ACCESS_MESSAGE[reason]);
    this.name = "CannotChangeAccessError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("E-mail ou senha incorretos.");
    this.name = "InvalidCredentialsError";
  }
}

export class NotAdminError extends Error {
  constructor() {
    super("Este usuário não tem acesso ao painel.");
    this.name = "NotAdminError";
  }
}

export class InvalidMfaCodeError extends Error {
  constructor() {
    super("Código incorreto ou vencido. Confira o app autenticador e digite o código atual.");
    this.name = "InvalidMfaCodeError";
  }
}

/** Limite de tentativas do checkout ou da página do pedido (o servidor barra quem repete demais). */
export class TooManyAttemptsError extends Error {
  constructor() {
    super("Muitas tentativas seguidas. Espere alguns minutos e tente de novo.");
    this.name = "TooManyAttemptsError";
  }
}

export class WrongCurrentPasswordError extends Error {
  constructor() {
    super("A senha atual não confere.");
    this.name = "WrongCurrentPasswordError";
  }
}

export class OutdatedLegalDocumentsError extends Error {
  constructor() {
    super("Os Termos de Uso ou a Política de Privacidade foram atualizados. Recarregue a página, leia a versão nova e tente de novo.");
    this.name = "OutdatedLegalDocumentsError";
  }
}

export class TooManyPrivacyAttemptsError extends Error {
  constructor() {
    super("Muitas tentativas seguidas. Por segurança, espere uma hora ou escreva para o e-mail de privacidade.");
    this.name = "TooManyPrivacyAttemptsError";
  }
}

export class TooManyOpenDataRequestsError extends Error {
  constructor() {
    super("Você já tem cinco solicitações em aberto. Aguarde a resposta delas antes de abrir outra.");
    this.name = "TooManyOpenDataRequestsError";
  }
}

export class DataSubjectNotFoundError extends Error {
  constructor() {
    super("Não encontramos um pedido com esse e-mail e esse código. Confira os dois e tente de novo.");
    this.name = "DataSubjectNotFoundError";
  }
}

export class SupportTicketNotFoundError extends Error {
  constructor() {
    super("Este chamado não existe mais.");
    this.name = "SupportTicketNotFoundError";
  }
}

export class SupportPriorityForbiddenError extends Error {
  constructor() {
    super("A prioridade de um chamado finalizado não muda mais.");
    this.name = "SupportPriorityForbiddenError";
  }
}

export class SupportStatusForbiddenError extends Error {
  constructor() {
    super("Só a desenvolvedora muda a situação do chamado.");
    this.name = "SupportStatusForbiddenError";
  }
}

export class SupportVisibilityForbiddenError extends Error {
  constructor() {
    super("Só a desenvolvedora decide quem vê o chamado.");
    this.name = "SupportVisibilityForbiddenError";
  }
}

export class SupportApprovalError extends Error {
  constructor(message = "Só dá para aprovar chamado que está aguardando o Jota.") {
    super(message);
    this.name = "SupportApprovalError";
  }
}

export class SupportNudgeError extends Error {
  constructor(message = "Só dá para cobrar o Jota em chamado que está aguardando ele.") {
    super(message);
    this.name = "SupportNudgeError";
  }
}

export class PreviewReadOnlyError extends Error {
  constructor() {
    super("Modo visualização: aqui você vê o painel como o Jota, mas nada é salvo. Volte para o seu painel para mexer.");
    this.name = "PreviewReadOnlyError";
  }
}

export class SupportAttachmentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupportAttachmentError";
  }
}

/** Vídeo do site recusado: tipo, tamanho ou arquivo que não abre. A frase já vem pronta para o Jota. */
export class SiteVideoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SiteVideoError";
  }
}

/** O bucket dos vídeos do site ainda não existe no banco: falta aplicar a migration site_videos. */
export class SiteVideoUploadUnavailableError extends Error {
  constructor() {
    super("O envio de vídeo ainda não foi liberado no servidor. Abra um chamado no Suporte para liberar.");
    this.name = "SiteVideoUploadUnavailableError";
  }
}

export class SupportLabelForbiddenError extends Error {
  constructor() {
    super("Só a desenvolvedora cria e escolhe as etiquetas do suporte.");
    this.name = "SupportLabelForbiddenError";
  }
}

export class SupportLabelNameTakenError extends Error {
  constructor(name: string) {
    super(`Já existe uma etiqueta "${name}".`);
    this.name = "SupportLabelNameTakenError";
  }
}

export class AccessForbiddenError extends Error {
  constructor() {
    super("Você não pode mudar o acesso deste usuário.");
    this.name = "AccessForbiddenError";
  }
}

export class SupportMergeForbiddenError extends Error {
  constructor() {
    super("Só a desenvolvedora junta e separa chamados.");
    this.name = "SupportMergeForbiddenError";
  }
}

export class SupportMergeError extends Error {
  constructor(message = "Não deu para juntar esses chamados. Atualize a página e tente de novo.") {
    super(message);
    this.name = "SupportMergeError";
  }
}

export class SupportDeleteForbiddenError extends Error {
  constructor() {
    super("Só a desenvolvedora apaga chamados.");
    this.name = "SupportDeleteForbiddenError";
  }
}

/** Cupom recusado no checkout (não existe, venceu, esgotou...). A mensagem é a que o cliente vê. */
export class CouponRejectedError extends Error {
  constructor(
    readonly reason: string,
    message: string,
  ) {
    super(message);
    this.name = "CouponRejectedError";
  }
}

export class CouponNotFoundError extends Error {
  constructor() {
    super("Este cupom não existe mais. Ele pode ter sido apagado.");
    this.name = "CouponNotFoundError";
  }
}

export class CountryTakenError extends Error {
  constructor(name: string) {
    super(`O país ${name} já está na lista. Escolha ele na lista.`);
    this.name = "CountryTakenError";
  }
}

/** A tabela de preços já tem uma faixa do mesmo tipo com o mesmo mínimo de seguidores. */
export class PricingTierTakenError extends Error {
  constructor() {
    super("Já existe uma faixa desse tipo com esse mínimo de seguidores. Edite a que já existe.");
    this.name = "PricingTierTakenError";
  }
}

export class CouponCodeTakenError extends Error {
  constructor(code: string) {
    super(`Já existe um cupom com o código ${code}. Escolha outro.`);
    this.name = "CouponCodeTakenError";
  }
}

export class StorageForbiddenError extends Error {
  constructor() {
    super("Só o admin e a desenvolvedora veem o armazenamento.");
    this.name = "StorageForbiddenError";
  }
}

export class TooManyDeliveryMessagesError extends Error {
  constructor(limit: number) {
    super(`Dá para guardar até ${limit} mensagens. Apague uma que não usa mais para salvar outra.`);
    this.name = "TooManyDeliveryMessagesError";
  }
}

export class DeliveryMessageNotFoundError extends Error {
  constructor() {
    super("Essa mensagem não existe mais. Pode ter sido apagada em outra aba.");
    this.name = "DeliveryMessageNotFoundError";
  }
}

/** Passaram 24h da última mensagem do cliente: a Meta só deixa puxar conversa com modelo aprovado. */
export class WhatsAppWindowClosedError extends Error {
  constructor() {
    super("Já passaram 24h da última mensagem deste cliente. O WhatsApp só libera responder quando ele mandar mensagem de novo.");
    this.name = "WhatsAppWindowClosedError";
  }
}

/** A IA não está configurada no servidor (falta a chave da Anthropic). */
export class WhatsAppAiUnavailableError extends Error {
  constructor() {
    super("A IA ainda não está conectada: falta cadastrar a chave da Anthropic no servidor.");
    this.name = "WhatsAppAiUnavailableError";
  }
}

export type PreorderRejection = "disabled" | "in_stock" | "full" | "tier_not_found";

const PREORDER_REJECTION_MESSAGE: Record<PreorderRejection, string> = {
  disabled: "A encomenda não está disponível agora. Fale com a gente no WhatsApp.",
  in_stock: "Chegou conta dessa faixa no estoque. Volte para a vitrine e compre na hora.",
  full: "As vagas de encomenda desse tipo acabaram por agora. Tente outra faixa ou peça para avisarmos quando chegar.",
  tier_not_found: "Essa faixa mudou na tabela de preços. Atualize a página e escolha de novo.",
};

/** O banco recusou a encomenda: a faixa mudou de situação entre a escolha e o pagamento. */
export class PreorderRejectedError extends Error {
  constructor(readonly reason: PreorderRejection) {
    super(PREORDER_REJECTION_MESSAGE[reason]);
    this.name = "PreorderRejectedError";
  }
}
