import type { Cents } from "./money";
import type { Order } from "./order";

/**
 * Cartão fidelidade (cashback). Mesmas regras da migration 20270211120000_loyalty_cashback: o banco calcula e aplica
 * o saldo; este arquivo espelha a conta para o modo demonstração e explica a regra nas telas.
 */
export const LOYALTY_PERCENT = 5;
/** A partir de qual compra paga o cliente ganha (a própria compra de número 2 já ganha). */
export const LOYALTY_MIN_PURCHASES = 2;
/** Dias que o saldo vale depois de liberado (fim da garantia). */
export const LOYALTY_VALIDITY_DAYS = 45;
/** O pedido nunca fica abaixo disso, igual ao cupom (`coupon_min_total_cents`). */
const MIN_TOTAL_CENTS = 500;

const DAY_MS = 86_400_000;

/** Saldo de um cliente (um CPF). `orderCodes` liga a carteira ao cliente da aba Clientes. */
export interface LoyaltyWallet {
  orderCodes: string[];
  /** Liberado e ainda dentro da validade. */
  available: Cents;
  /** Ganho que ainda espera a entrega ou o fim da garantia. */
  pending: Cents;
  used: Cents;
  expired: Cents;
  nextReleaseAt: string | null;
  /** Quando vence a parte do saldo disponível que vence primeiro. */
  nextExpiryAt: string | null;
}

export type LoyaltyBalance = Omit<LoyaltyWallet, "orderCodes">;

export type LoyaltyOrder = Pick<Order, "code" | "cartCode" | "status" | "total" | "createdAt" | "deliveredAt" | "refundedAt" | "loyaltyCredit">;

interface Lot {
  credit: Cents;
  releasedAt: number | null;
  expiresAt: number | null;
  left: Cents;
}

const isValidPurchase = (order: LoyaltyOrder) => (order.status === "paid" || order.status === "delivered") && !order.refundedAt;

const purchaseKeyOf = (order: LoyaltyOrder) => order.cartCode ?? order.code;

/** Como `loyalty_lots`: cada pedido de uma compra de número >= LOYALTY_MIN_PURCHASES gera 5% do que foi pago. */
function lotsOf(orders: readonly LoyaltyOrder[], guaranteeDays: number): Lot[] {
  const purchases = orders.filter(isValidPurchase);
  const startedAt = new Map<string, string>();
  for (const order of purchases) {
    const key = purchaseKeyOf(order);
    const current = startedAt.get(key);
    if (!current || order.createdAt < current) startedAt.set(key, order.createdAt);
  }
  const ranking = [...startedAt.entries()].sort(([keyA, a], [keyB, b]) => a.localeCompare(b) || keyA.localeCompare(keyB));
  const numberOf = new Map(ranking.map(([key], index) => [key, index + 1]));
  return purchases
    .filter((order) => (numberOf.get(purchaseKeyOf(order)) ?? 0) >= LOYALTY_MIN_PURCHASES)
    .map((order) => {
      const credit = Math.floor((order.total * LOYALTY_PERCENT) / 100);
      const delivered = Date.parse(order.deliveredAt ?? order.createdAt);
      const releasedAt = order.status === "delivered" ? delivered + guaranteeDays * DAY_MS : null;
      const expiresAt = releasedAt === null ? null : releasedAt + LOYALTY_VALIDITY_DAYS * DAY_MS;
      return { credit, releasedAt, expiresAt, left: credit };
    })
    .filter((lot) => lot.credit > 0);
}

const isoOrNull = (time: number | null) => (time === null ? null : new Date(time).toISOString());

const earliest = (times: readonly (number | null)[]) => {
  const valid = times.filter((time): time is number => time !== null);
  return valid.length > 0 ? Math.min(...valid) : null;
};

/**
 * Como `loyalty_wallet`: os pedidos de um cliente viram o saldo de agora. Cada uso gasta primeiro o que vence primeiro,
 * entre o que já estava liberado e válido na hora do pedido.
 */
export function loyaltyBalanceOf(orders: readonly LoyaltyOrder[], guaranteeDays: number, now: Date = new Date()): LoyaltyBalance {
  const at = now.getTime();
  const lots = lotsOf(orders, guaranteeDays);
  const pending = lots.filter((lot) => lot.releasedAt === null || lot.releasedAt > at);
  const released = lots
    .filter((lot) => lot.releasedAt !== null && lot.releasedAt <= at)
    .sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0));
  const spends = orders
    .filter((order) => order.loyaltyCredit > 0 && order.status !== "canceled")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.code.localeCompare(b.code));

  for (const spend of spends) {
    const spentAt = Date.parse(spend.createdAt);
    let need = spend.loyaltyCredit;
    for (const lot of released) {
      if (need === 0) break;
      if (lot.left > 0 && (lot.releasedAt ?? Infinity) <= spentAt && (lot.expiresAt ?? 0) > spentAt) {
        const take = Math.min(need, lot.left);
        lot.left -= take;
        need -= take;
      }
    }
  }

  const valid = released.filter((lot) => (lot.expiresAt ?? 0) > at && lot.left > 0);
  return {
    available: valid.reduce((sum, lot) => sum + lot.left, 0),
    pending: pending.reduce((sum, lot) => sum + lot.credit, 0),
    used: spends.reduce((sum, order) => sum + order.loyaltyCredit, 0),
    expired: released.filter((lot) => (lot.expiresAt ?? 0) <= at).reduce((sum, lot) => sum + lot.left, 0),
    nextReleaseAt: isoOrNull(earliest(pending.map((lot) => lot.releasedAt))),
    nextExpiryAt: isoOrNull(earliest(valid.map((lot) => lot.expiresAt))),
  };
}

/**
 * Quanto do saldo entra no pedido, igual a `apply_loyalty_credit`: o pedido não fica abaixo de R$ 5,00 e, no
 * pagamento dividido, a 2ª parte também não.
 */
export function usableLoyaltyCredit(available: Cents, subtotal: Cents, split: boolean, firstPart: Cents | null): Cents {
  const limits = [available, subtotal - MIN_TOTAL_CENTS];
  if (split) limits.push(subtotal - (firstPart ?? subtotal) - MIN_TOTAL_CENTS);
  return Math.max(0, Math.min(...limits));
}

/** Mesma chave de `whatsapp_phone_key`: só dígitos, com o 55, e celular do Brasil sem o nono dígito. */
export function loyaltyPhoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const full = digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
  return full.length === 13 && full[4] === "9" ? full.slice(0, 4) + full.slice(5) : full;
}

/** O cliente tem alguma coisa para mostrar (saldo, a liberar, usado ou vencido). */
export const hasLoyaltyActivity = (wallet: LoyaltyBalance) => wallet.available + wallet.pending + wallet.used + wallet.expired > 0;

/** Texto curto da regra, para o checkout. */
export const LOYALTY_RULE_TEXT = `A partir da ${LOYALTY_MIN_PURCHASES}ª compra, ${LOYALTY_PERCENT}% do valor volta como saldo para a próxima, liberado depois da garantia e válido por ${LOYALTY_VALIDITY_DAYS} dias.`;
