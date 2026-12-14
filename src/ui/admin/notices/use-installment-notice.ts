import { useCallback, useState } from "react";
import { wasInstallmentPaid } from "@/application/installment-notice-use-cases";
import { INSTALLMENT_NOTICE, installmentNoticeStageOf } from "@/domain/installment-notice";
import { useAdminView } from "../admin-view";
import { useAdminQuery } from "../hooks";
import { useDailyDismissal } from "./use-daily-dismissal";

const PAID_KEY = `jota:notice:installment-${INSTALLMENT_NOTICE.number}:paid`;

function paidOnThisDevice(): boolean {
  try {
    return window.localStorage.getItem(PAID_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Card da parcela: aparece a partir do dia de começar, uma vez por dia neste aparelho, até o Jota dizer que pagou.
 * O "Já paguei" fica no chat (vale em qualquer aparelho) e também neste aparelho (caso o chat ainda não tenha carregado).
 * Quando a desenvolvedora está vendo ou testando como o Jota, nada é guardado.
 */
export function useInstallmentNotice(today: string) {
  const { mode } = useAdminView();
  const stage = installmentNoticeStageOf(today);
  const [paid, setPaid] = useState(paidOnThisDevice);
  const laterToday = useDailyDismissal(`installment-${INSTALLMENT_NOTICE.number}`, today);
  const active = stage !== null && !paid;
  const paidInChat = useAdminQuery((deps) => (active ? wasInstallmentPaid(deps) : Promise.resolve(false)), `installment-paid:${active}`);

  const markPaid = useCallback(() => {
    setPaid(true);
    if (mode !== "self") return;
    try {
      window.localStorage.setItem(PAID_KEY, new Date().toISOString());
    } catch (error) {
      console.error("Não foi possível lembrar que a parcela foi paga", error);
    }
  }, [mode]);

  const due = active && !laterToday.dismissed;
  // Se o chat não carregar, o card aparece mesmo assim: melhor lembrar à toa do que esquecer.
  const visible = due && paidInChat.status !== "loading" && !(paidInChat.status === "success" && paidInChat.data);

  return {
    stage: visible ? stage : null,
    /** Enquanto confere o chat, segura os outros cards para não piscar um e trocar pelo da parcela. */
    checking: due && paidInChat.status === "loading",
    sendsForReal: mode === "self",
    later: laterToday.dismiss,
    markPaid,
  };
}
