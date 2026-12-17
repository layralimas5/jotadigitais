import { siteConfig } from "@/app/config";
import { deviceLabelOf, type AccountDevice } from "@/domain/account-device";
import { EMPTY_DELIVERY_LOGIN, type DeliveryLogin } from "@/domain/delivery-login";
import { fillDeliveryTemplate, fillTemplate, type DeliveryLines, type MessageTemplateKey, type MessageTemplates } from "@/domain/message-template";
import type { LoyaltyWallet } from "@/domain/loyalty";
import { formatBRL } from "@/domain/money";
import type { DeliveryTarget, Order, OrderStatus } from "@/domain/order";
import { PLATFORM_LABEL } from "@/domain/platform";
import { formatDate } from "./dates";
import { firstNameOf } from "./whatsapp";

const ORDER_TEMPLATE: Record<OrderStatus, MessageTemplateKey> = {
  awaiting_payment: "order_received",
  paid: "payment_confirmed",
  delivered: "order_delivered",
  canceled: "customer_hello",
};

/** O que a entrega precisa além do pedido e do login. */
export interface DeliveryContext {
  /** Prazo da garantia (aba Site), para o `{dias}`. */
  guaranteeDays: number;
  device?: AccountDevice | null;
  /** Frases do fim da entrega (aparelho, códigos reserva, garantia do Instagram). Sem elas, valem as padrão. */
  lines?: DeliveryLines;
}

/** Mensagem do WhatsApp para o pedido, conforme a etapa em que ele está. A de entrega leva o login da conta. */
export function orderMessage(templates: MessageTemplates, order: Order, guaranteeDays: number, login: DeliveryLogin = EMPTY_DELIVERY_LOGIN): string {
  const key = ORDER_TEMPLATE[order.status];
  if (key === "order_delivered") return deliveryMessage(templates.order_delivered, order, login, { guaranteeDays, lines: templates });
  return fillTemplate(templates[key], orderValuesOf(order));
}

/**
 * Orientações para quem comprou a conta: pago ou entregue já recebe o modelo "Conta entregue"
 * (com o e-mail e a senha); reservado ainda sem pagamento recebe "Pedido recebido".
 */
export function buyerMessage(templates: MessageTemplates, order: Order, login: DeliveryLogin, context: Omit<DeliveryContext, "lines">): string {
  if (order.status === "awaiting_payment") return fillTemplate(templates.order_received, orderValuesOf(order));
  return deliveryMessage(templates.order_delivered, order, login, { ...context, lines: templates });
}

/**
 * Mensagem de entrega (a padrão ou uma salva) com o e-mail e o login do perfil, para mandar depois do pagamento.
 * Com aparelho ou códigos reserva na ficha da conta, leva também a frase de cada um; conta do Instagram leva a da
 * garantia. Venda por fora não tem pedido: o "(pedido ...)" sai do texto.
 */
export function deliveryMessage(body: string, order: DeliveryTarget, login: DeliveryLogin, context: DeliveryContext): string {
  const values = { ...orderValuesOf(order), dispositivo: deviceLabelOf(context.device ?? null), dias: String(context.guaranteeDays) };
  const text = order.code === null ? body.replace(ORDER_CODE_MENTION, "") : body;
  return fillDeliveryTemplate(text, values, login, context.lines, order.accountPlatform);
}

/** "(pedido {pedido})" inteiro ou, escrito de outro jeito, só a variável. */
const ORDER_CODE_MENTION = /[ \t]*\(pedido:? \{pedido\}\)|\{pedido\}/gi;

const orderValuesOf = (order: DeliveryTarget) => ({
  nome: firstNameOf(order.customer.name),
  pedido: order.code ?? "",
  conta: order.accountHandle,
  valor: formatBRL(order.total),
  rede: PLATFORM_LABEL[order.accountPlatform],
  loja: siteConfig.name,
});

/** Mensagem para uma pessoa (lead do CRM ou cliente), sem dados de pedido. */
export function personMessage(templates: MessageTemplates, key: "crm_follow_up" | "customer_hello", name: string): string {
  return fillTemplate(templates[key], { nome: firstNameOf(name), loja: siteConfig.name });
}

/** Aviso do cashback disponível, com o saldo e quando vence a parte que vence primeiro. */
export function loyaltyMessage(templates: MessageTemplates, name: string, wallet: Pick<LoyaltyWallet, "available" | "nextExpiryAt">): string {
  return fillTemplate(templates.loyalty_credit, {
    nome: firstNameOf(name),
    saldo: formatBRL(wallet.available),
    validade: wallet.nextExpiryAt ? formatDate(wallet.nextExpiryAt) : "",
    loja: siteConfig.name,
  });
}
