import type { BrazilState } from "./brazil";
import type { LeadSource } from "./lead";
import type { Cents } from "./money";
import { PAYMENT_PLANS, type OrderPayment, type PaymentPlan } from "./payment";
import type { Platform } from "./platform";
import type { OrderPreorder } from "./preorder";

/** Forma de pagamento do pedido inteiro. As divididas viram duas cobranças em `Order.payments`. */
export const PAYMENT_METHODS = PAYMENT_PLANS;

export type PaymentMethod = PaymentPlan;

export const ORDER_STATUSES = ["awaiting_payment", "paid", "delivered", "canceled"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Ficha preenchida no checkout. Pedidos de antes da ficha completa (e a página pública do pedido,
 * que nunca devolve dado pessoal) chegam com esses campos vazios.
 */
export interface Customer {
  name: string;
  /** Pedidos de antes do checkout sem e-mail. Os novos chegam sem. */
  email: string | null;
  whatsapp: string | null;
  /** CPF ou CNPJ, só números. */
  document: string | null;
  /** AAAA-MM-DD */
  birthDate: string | null;
  instagram: string | null;
  city: string | null;
  state: BrazilState | null;
  /** Como conheceu a loja. */
  source: LeadSource | null;
  /** Quem indicou, como o cliente escreveu. Só quando `source` é indicação. */
  referredBy: string | null;
}

/**
 * Para quem vai o acesso de uma conta e qual conta é. Todo pedido serve; venda por fora e troca de conta montam um
 * sem passar pelo site, e aí `code` é nulo.
 */
export interface DeliveryTarget {
  code: string | null;
  accountId: string | null;
  accountHandle: string;
  accountPlatform: Platform;
  customer: Pick<Customer, "name" | "whatsapp">;
  total: Cents;
}

/** Uma conta do carrinho, como a página pública do pedido mostra (sem dado pessoal). */
export interface OrderCartItem {
  code: string;
  accountHandle: string;
  accountName: string;
  accountPlatform: Platform;
  /** Já com a parte do desconto do cupom (e do cashback) que coube a esta conta. */
  total: Cents;
  discount: Cents;
  /** Parte do saldo de cashback que coube a esta conta. */
  loyaltyCredit: Cents;
  status: OrderStatus;
}

export interface Order {
  code: string;
  accountId: string | null;
  accountHandle: string;
  accountName: string;
  accountPlatform: Platform;
  customer: Customer;
  paymentMethod: PaymentMethod;
  /** Já com o desconto do cupom. */
  total: Cents;
  /** Cupom usado no checkout; nulo sem cupom. */
  couponCode: string | null;
  /** Quanto o cupom tirou do preço da conta (0 sem cupom). */
  discount: Cents;
  /** Saldo de cashback (cartão fidelidade) abatido neste pedido; 0 sem saldo. Já descontado de `total`. */
  loyaltyCredit: Cents;
  status: OrderStatus;
  /** Até quando a conta fica reservada esperando o pagamento. */
  expiresAt: string;
  createdAt: string;
  /** Quando o pedido foi marcado como entregue; a garantia conta daqui. */
  deliveredAt: string | null;
  /**
   * Quando o Jota devolveu o dinheiro: pagamento que caiu em pedido cancelado ("Já estornei") ou venda paga ou
   * entregue reembolsada pelo painel ("Reembolsar").
   */
  refundedAt: string | null;
  /** Quanto foi devolvido no "Reembolsar" (pode ser parcial). Nulo sem reembolso e no "Já estornei". */
  refundAmount: Cents | null;
  /** Motivo anotado no "Reembolsar". */
  refundNote: string | null;
  /** Código do cupom de saldo quando o "Reembolsar" virou saldo em vez de dinheiro. */
  refundCreditCode: string | null;
  /** Quando o Jota marcou "Conta banida"; nulo se a conta não foi banida. */
  bannedAt: string | null;
  /** A conta que foi banida (depois de uma troca, o pedido aponta para a conta nova). */
  bannedAccountHandle: string | null;
  /** Como o cliente foi atendido quando a conta foi banida. */
  banResolution: BanResolution | null;
  /** Observação anotada na "Conta banida". */
  banNote: string | null;
  /** Cobranças do pedido, na ordem. Pedidos de antes do pagamento dividido chegam sem nenhuma. */
  payments: OrderPayment[];
  /**
   * Código do pedido principal quando a conta foi comprada num carrinho (no principal, é o próprio código).
   * O principal recebe as cobranças do carrinho inteiro; os outros acompanham o status dele.
   */
  cartCode: string | null;
  /** Contas do carrinho, o principal primeiro. Só a página pública do pedido principal recebe; nos outros casos, vazio. */
  cartItems: OrderCartItem[];
  /** Encomenda: a faixa paga antes de a conta chegar. Nulo em compra de conta do estoque. */
  preorder: OrderPreorder | null;
}

/** Mesmo limite da função `cart_max_items` no banco. */
export const MAX_CART_ITEMS = 10;

export const isCartLead = (order: Pick<Order, "code" | "cartCode">) => order.cartCode === order.code;

/** Pedido que faz parte de um carrinho mas não é o principal: o pagamento fica no principal. */
export const isCartMember = (order: Pick<Order, "code" | "cartCode">) => order.cartCode !== null && order.cartCode !== order.code;

/** Total, desconto e cashback que o cliente paga: o carrinho inteiro no pedido principal, a conta sozinha nos outros. */
export function chargedAmounts(order: Pick<Order, "total" | "discount" | "loyaltyCredit" | "cartItems">): {
  total: Cents;
  discount: Cents;
  loyaltyCredit: Cents;
} {
  if (order.cartItems.length === 0) return { total: order.total, discount: order.discount, loyaltyCredit: order.loyaltyCredit };
  return {
    total: order.cartItems.reduce((sum, item) => sum + item.total, 0),
    discount: order.cartItems.reduce((sum, item) => sum + item.discount, 0),
    loyaltyCredit: order.cartItems.reduce((sum, item) => sum + item.loyaltyCredit, 0),
  };
}

export const MAX_CARD_INSTALLMENTS = 12;

/** Tempo que a conta fica segura para quem fez o pedido. Passou disso sem pagar, o pedido cai sozinho (pg_cron) e a conta volta. */
export const RESERVATION_HOLD_MINUTES = 60;

/** Mesmas regras do gatilho `sync_order_status` no banco. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  awaiting_payment: ["paid", "canceled"],
  paid: ["delivered", "canceled"],
  delivered: [],
  canceled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

/**
 * Pagamento que caiu depois do cancelamento (cartão aberto além da reserva, Pix atrasado) e a conta já
 * não estava livre: o cliente pagou e ficou sem conta. Fica no painel até o Jota marcar o estorno.
 */
export function needsRefund(order: Pick<Order, "status" | "payments" | "refundedAt">): boolean {
  return order.status === "canceled" && !order.refundedAt && order.payments.some((payment) => payment.status === "paid");
}

/** Quanto o cliente pagou no pedido (com juros do cartão, quando houver). */
export function paidAmountOf(order: Pick<Order, "payments">): Cents {
  return order.payments
    .filter((payment) => payment.status === "paid")
    .reduce((sum, payment) => sum + (payment.card?.paidAmount ?? payment.pix?.paidAmount ?? payment.amount), 0);
}

/**
 * Dinheiro: o valor volta para o cliente e entra como despesa "Reembolsos".
 * Saldo: o valor vira um cupom de valor fixo e uso único para a próxima compra, sem despesa (o dinheiro fica no caixa).
 */
export const REFUND_METHODS = ["money", "credit"] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

/** Mesmo mínimo de qualquer cupom de valor fixo (checagem de coupons.value no banco). */
export const MIN_CREDIT_CENTS: Cents = 100;

/** O que o Jota informa no "Reembolsar". */
export interface OrderRefund {
  method: RefundMethod;
  amount: Cents;
  /** A conta volta para a vitrine (disponível para venda de novo). */
  restock: boolean;
  /** Motivo ou combinado com o cliente; vai também nas observações da despesa. */
  note: string | null;
}

/** Mesmo limite da checagem de orders.refund_note no banco. */
export const MAX_REFUND_NOTE_LENGTH = 280;

export interface OrderRefundResult {
  restocked: boolean;
  /** Código do cupom criado quando o reembolso virou saldo. */
  creditCode: string | null;
}

/**
 * "Conta banida": o cliente recebe o dinheiro de volta (entra em Reembolsos), um saldo para a próxima compra ou outra
 * conta do estoque. Nos três casos a comissão do afiliado é cancelada e a conta banida não volta para a vitrine.
 */
export const BAN_RESOLUTIONS = ["money", "credit", "replacement"] as const;
export type BanResolution = (typeof BAN_RESOLUTIONS)[number];

export const BAN_RESOLUTION_LABEL: Record<BanResolution, string> = {
  money: "Dinheiro devolvido",
  credit: "Virou saldo",
  replacement: "Recebeu outra conta",
};

/** O que o Jota informa na "Conta banida". `amount` vale para dinheiro e saldo; `newAccountId`, para outra conta. */
export interface OrderBan {
  resolution: BanResolution;
  amount: Cents | null;
  newAccountId: string | null;
  note: string | null;
}

export interface OrderBanResult {
  /** Código do cupom criado quando a resolução foi saldo. */
  creditCode: string | null;
}

export const isBanned = (order: Pick<Order, "bannedAt">) => Boolean(order.bannedAt);

/** Mesmo filtro da função `report_banned_account`: venda paga ou entregue, sem reembolso, com conta, uma vez. */
export const canReportBan = (order: Pick<Order, "status" | "refundedAt" | "bannedAt" | "accountId">) =>
  canRefund(order) && !isBanned(order) && order.accountId !== null;

/** Venda desfeita: dinheiro devolvido ("Reembolsar" ou "Já estornei") ou valor que virou saldo. */
export const isRefunded = (order: Pick<Order, "refundedAt">) => Boolean(order.refundedAt);

export const isRefundedToCredit = (order: Pick<Order, "refundCreditCode">) => Boolean(order.refundCreditCode);

/** Só venda paga ou entregue, uma vez. O pedido segue pago/entregue: a despesa de reembolso é que desconta o lucro. */
export function canRefund(order: Pick<Order, "status" | "refundedAt">): boolean {
  return (order.status === "paid" || order.status === "delivered") && !isRefunded(order);
}

/**
 * Até quanto dá para reembolsar, mesma regra da função `refund_order` no banco: o total da conta ou, fora de
 * carrinho, o que o cliente pagou de fato (com juros do cartão). No carrinho as cobranças ficam no principal e
 * somam todas as contas, então o teto é o total desta conta.
 */
export function maxRefundOf(order: Pick<Order, "total" | "cartCode" | "payments">): Cents {
  return order.cartCode === null ? Math.max(order.total, paidAmountOf(order)) : order.total;
}

/** Quanto voltou para o cliente: o valor do "Reembolsar" ou, no "Já estornei", o que ele tinha pago. */
export const refundedAmountOf = (order: Pick<Order, "refundAmount" | "payments">): Cents => order.refundAmount ?? paidAmountOf(order);

/** Status que o painel ainda pode dar ao pedido. Venda reembolsada fica parada, como no gatilho `sync_order_status`. */
/** Encomenda sem conta ainda não tem o que entregar: "Entregue" só aparece depois que a conta chega. */
export const nextStatusesOf = (order: Pick<Order, "status" | "refundedAt"> & Partial<Pick<Order, "preorder" | "accountId">>): readonly OrderStatus[] => {
  if (isRefunded(order)) return [];
  const waitingStock = order.preorder != null && order.accountId === null;
  return waitingStock ? ORDER_TRANSITIONS[order.status].filter((status) => status !== "delivered") : ORDER_TRANSITIONS[order.status];
};

export function isReservationExpired(order: Pick<Order, "status" | "expiresAt">, now: Date = new Date()): boolean {
  return order.status === "awaiting_payment" && new Date(order.expiresAt).getTime() <= now.getTime();
}

/** Quem comprou a conta: o pedido mais recente dela que não foi cancelado nem reembolsado. */
export function buyerOrderOf(orders: readonly Order[], accountId: string): Order | null {
  return (
    orders
      .filter((order) => order.accountId === accountId && order.status !== "canceled" && !isRefunded(order))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null
  );
}

export function generateOrderCode(random: () => number = Math.random): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const chars = Array.from({ length: 6 }, () => alphabet[Math.floor(random() * alphabet.length)]);
  return `JD-${chars.join("")}`;
}

export function maskEmail(email: string): string {
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 2)}***@${domain}`;
}
