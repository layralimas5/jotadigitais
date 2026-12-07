import { formatBRL, type Cents } from "@/domain/money";
import type { Customer } from "@/domain/order";
import { whatsappChatUrl } from "../lib/whatsapp";

export interface IssuedCredit {
  code: string;
  amount: Cents;
}

/** Mensagem que o Jota manda para a cliente com o código do saldo. */
export function creditMessageOf(customerName: string, credit: IssuedCredit): string {
  const firstName = customerName.trim().split(/\s+/)[0] ?? "";
  const greeting = firstName ? `Oi, ${firstName}!` : "Oi!";
  return (
    `${greeting} Seu saldo de ${formatBRL(credit.amount)} ficou guardado aqui na Jota Digitais. ` +
    `Na próxima compra, é só colocar o código ${credit.code} no campo de cupom do checkout. Ele vale para uma compra.`
  );
}

/** Conversa com a cliente já com a mensagem do saldo. Nulo quando o pedido não tem WhatsApp. */
export function creditWhatsappUrlOf(customer: Pick<Customer, "name" | "whatsapp">, credit: IssuedCredit): string | null {
  return customer.whatsapp ? whatsappChatUrl(customer.whatsapp, creditMessageOf(customer.name, credit)) : null;
}
