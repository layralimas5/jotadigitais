import { formatBRL, type Cents } from "./money";
import type { StaffChatMessage } from "./staff-chat";

/**
 * Card no painel do Jota lembrando da 2ª parcela da Layra (pedido da Layra em 14/12): aparece a partir de 19/12/2026
 * (horário de Brasília), vence em 21/12/2026 e, depois disso, continua aparecendo como "em aberto" até ele avisar
 * que pagou. O "Já paguei" vira mensagem no chat com a Layra, que recebe o aviso no sininho e no celular.
 */
export const INSTALLMENT_NOTICE = {
  number: 2,
  amount: 75_000 satisfies Cents,
  /** AAAA-MM-DD. */
  startsOn: "2026-12-19",
  dueOn: "2026-12-21",
} as const;

export type InstallmentNoticeStage = "upcoming" | "due-today" | "overdue";

/** `today` é AAAA-MM-DD no horário de Brasília. Antes do dia de começar, não há card. */
export function installmentNoticeStageOf(today: string): InstallmentNoticeStage | null {
  if (today < INSTALLMENT_NOTICE.startsOn) return null;
  if (today < INSTALLMENT_NOTICE.dueOn) return "upcoming";
  return today === INSTALLMENT_NOTICE.dueOn ? "due-today" : "overdue";
}

/** "2026-12-21" vira "21/12/2026". */
const brazilianDate = (isoDate: string): string => `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`;

const amountLabel = formatBRL(INSTALLMENT_NOTICE.amount);
const dueLabel = brazilianDate(INSTALLMENT_NOTICE.dueOn);
const installmentLabel = `${INSTALLMENT_NOTICE.number}ª parcela da Layra`;

export const INSTALLMENT_NOTICE_COPY: Record<InstallmentNoticeStage, { title: string; body: string }> = {
  upcoming: {
    title: `A ${installmentLabel} vence dia ${dueLabel.slice(0, 5)}`,
    body: `Lembrete: a ${installmentLabel}, de ${amountLabel}, vence em ${dueLabel}.`,
  },
  "due-today": {
    title: `A ${installmentLabel} vence hoje`,
    body: `A ${installmentLabel}, de ${amountLabel}, vence hoje (${dueLabel}).`,
  },
  overdue: {
    title: `A ${installmentLabel} está em aberto`,
    body: `A ${installmentLabel}, de ${amountLabel}, venceu em ${dueLabel}. Se já pagou, é só avisar aqui embaixo.`,
  },
};

/** Início fixo da mensagem do chat: é por ele que o card sabe, em qualquer aparelho, que o Jota já avisou. */
const PAID_MESSAGE_START = `Já paguei a ${INSTALLMENT_NOTICE.number}ª parcela`;

export const INSTALLMENT_PAID_MESSAGE = `${PAID_MESSAGE_START} (${amountLabel}, vencimento ${dueLabel}).`;

/** O Jota (admin) já mandou o "Já paguei" no chat? */
export const installmentPaidIn = (messages: readonly StaffChatMessage[]): boolean =>
  messages.some((message) => message.author?.role === "admin" && message.body.startsWith(PAID_MESSAGE_START));
