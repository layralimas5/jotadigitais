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

/** Destino da conta devolvida: volta para a vitrine, fica em observação como banida ou segue como vendida. */
export const OLD_ACCOUNT_FATES = ["restock", "banned", "sold"] as const;

export type OldAccountFate = (typeof OLD_ACCOUNT_FATES)[number];

export interface AccountSwap {
  /** Conta que o cliente devolve. */
  oldAccountId: string;
  newAccountId: string;
  fate: OldAccountFate;
  /** Anotação da conta banida; nula nos outros destinos. */
  note: string | null;
}

/** Nulos quando a conta devolvida foi marcada como vendida à mão, sem pedido nem receita. */
export interface AccountSwapResult {
  customerName: string | null;
  customerWhatsapp: string | null;
  orderCode: string | null;
}
