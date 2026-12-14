import { INSTALLMENT_PAID_MESSAGE, installmentPaidIn } from "@/domain/installment-notice";
import type { AdminDeps } from "./admin-use-cases";

/** O "Já paguei" já está no chat com a Layra? */
export async function wasInstallmentPaid(deps: AdminDeps): Promise<boolean> {
  const { messages } = await deps.chat.list();
  return installmentPaidIn(messages);
}

/** Avisa a Layra pelo chat (o chat já manda o aviso para o sininho e o celular dela). */
export async function confirmInstallmentPaid(deps: AdminDeps): Promise<true> {
  await deps.chat.send(INSTALLMENT_PAID_MESSAGE, null);
  return true;
}
