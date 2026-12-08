import { heldByOtherMessage, minutesUntil } from "@/domain/checkout-hold";
import type { CheckoutHoldState } from "@/ui/hooks/useCheckoutHold";

const minutesText = (minutes: number) => `${minutes} ${minutes === 1 ? "minuto" : "minutos"}`;

/**
 * O que o leitor de tela fala quando a situação da pré-reserva muda (uma vez por situação). O último minuto e o fim do
 * prazo ficam com o relógio (CheckoutHoldTimer).
 */
export function holdAnnouncement(state: CheckoutHoldState, isCart: boolean): string {
  switch (state.status) {
    case "held":
      return `${isCart ? "As contas estão guardadas" : "A conta está guardada"} para você por ${minutesText(minutesUntil(state.expiresAt))}. Finalize antes disso.`;
    case "held_by_other":
      return heldByOtherMessage(isCart ? state.accounts.map((account) => account.handle) : [], minutesUntil(state.until));
    case "unavailable":
      return isCart ? "Uma conta do carrinho não está mais disponível." : "Esta conta não está mais disponível.";
    case "busy":
      return "Você já está finalizando outra compra.";
    case "expired":
      return "O tempo guardado para você acabou há pouco e não renova. Ainda dá para finalizar.";
    case "starting":
    case "unprotected":
      return "";
  }
}
