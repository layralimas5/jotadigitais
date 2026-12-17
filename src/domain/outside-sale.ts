import type { ExpensePaymentMethod } from "./finance";
import type { Cents } from "./money";

/** Venda fechada fora do site (WhatsApp, pessoalmente): mesmas regras de `register_outside_sale` no banco. */
export interface OutsideSale {
  accountId: string;
  customerName: string;
  /** Só dígitos, com DDD. */
  customerWhatsapp: string;
  amount: Cents;
  paymentMethod: ExpensePaymentMethod;
}

export interface AccountSwap {
  /** Conta que o cliente devolve. */
  oldAccountId: string;
  newAccountId: string;
  /** A conta devolvida volta para a vitrine. */
  restock: boolean;
}

/** Nulos quando a conta devolvida foi marcada como vendida à mão, sem pedido nem receita. */
export interface AccountSwapResult {
  customerName: string | null;
  customerWhatsapp: string | null;
  orderCode: string | null;
}
