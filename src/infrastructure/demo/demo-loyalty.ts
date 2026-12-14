import { loyaltyBalanceOf, loyaltyPhoneKey, hasLoyaltyActivity, usableLoyaltyCredit, type LoyaltyWallet } from "@/domain/loyalty";
import type { Cents } from "@/domain/money";
import type { Customer, Order } from "@/domain/order";
import type { DemoState } from "./demo-database";

/** Mesmo padrão do banco quando a aba Site ainda não foi salva. */
const DEFAULT_GUARANTEE_DAYS = 7;

const guaranteeDaysOf = (state: DemoState) => state.settings?.guaranteeDays ?? DEFAULT_GUARANTEE_DAYS;

/** Pedidos salvos no navegador antes do cashback não têm o campo. */
const withLoyalty = (order: Order): Order => ({ ...order, loyaltyCredit: order.loyaltyCredit ?? 0 });

const ordersOfDocument = (state: DemoState, document: string) =>
  state.orders.filter((order) => order.customer.document === document).map(withLoyalty);

const isValidPurchase = (order: Order) => (order.status === "paid" || order.status === "delivered") && !order.refundedAt;

/**
 * Como `apply_loyalty_credit`: quanto do saldo do CPF entra no pedido novo. O WhatsApp do pedido tem que ser o de uma
 * compra paga daquele CPF.
 */
export function demoLoyaltyCredit(state: DemoState, customer: Customer, subtotal: Cents, split: boolean, firstPart: Cents | null): Cents {
  const { document, whatsapp } = customer;
  if (!document || !whatsapp) return 0;
  const orders = ordersOfDocument(state, document);
  const phone = loyaltyPhoneKey(whatsapp);
  const owner = orders.some((order) => isValidPurchase(order) && order.customer.whatsapp && loyaltyPhoneKey(order.customer.whatsapp) === phone);
  if (!owner) return 0;
  const { available } = loyaltyBalanceOf(orders, guaranteeDaysOf(state));
  return usableLoyaltyCredit(available, subtotal, split, firstPart);
}

/** Como `list_loyalty_wallets`: uma carteira por CPF com algum movimento de cashback. */
export function demoLoyaltyWallets(state: DemoState): LoyaltyWallet[] {
  const documents = new Set(state.orders.map((order) => order.customer.document).filter((document): document is string => Boolean(document)));
  return [...documents]
    .map((document) => {
      const orders = ordersOfDocument(state, document);
      return { orderCodes: orders.map((order) => order.code), ...loyaltyBalanceOf(orders, guaranteeDaysOf(state)) };
    })
    .filter(hasLoyaltyActivity);
}
