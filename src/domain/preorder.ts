import { formatCount, type Account } from "./account";
import type { AccountPricingRule } from "./account-pricing";
import type { Cents } from "./money";
import type { Platform } from "./platform";
import { STOCK_CATEGORY_LABEL, stockCategoryOf, type StockCategory } from "./stock";

/**
 * Encomenda (migration 20270226120000_preorders): o cliente paga uma faixa da tabela de preços que está sem conta no
 * estoque e recebe a primeira conta que chegar e bater com ela. Regras combinadas com o Jota no chamado 21013a89.
 */
export const PREORDER_DEADLINE_DAYS = 20;

export const PREORDER_SLOTS_PER_CATEGORY = 2;

/** Uma faixa que o site oferece para encomendar: tipo, seguidores de `minFollowers` até antes de `maxFollowers`. */
export interface PreorderTier {
  category: StockCategory;
  platform: Platform;
  minFollowers: number;
  /** Nulo na faixa mais alta do tipo: dali para cima. */
  maxFollowers: number | null;
  price: Cents;
  /** Quantas encomendas o tipo ainda aceita agora (0 = lotado). */
  openSlots: number;
}

/** A faixa encomendada, como o pedido guarda. */
export interface OrderPreorder {
  category: StockCategory;
  minFollowers: number;
  maxFollowers: number | null;
  /** Até quando a loja garante a entrega; começa a contar no pagamento. */
  deadlineAt: string | null;
  /** Quando a conta chegou e foi separada para o pedido. */
  assignedAt: string | null;
}

export type PreorderTierKey = Pick<PreorderTier, "category" | "minFollowers">;

export const sameTier = (a: PreorderTierKey, b: PreorderTierKey) => a.category === b.category && a.minFollowers === b.minFollowers;

/** "2 mil a 10 mil seguidores", "10 mil seguidores ou mais", "qualquer quantidade de seguidores". */
export function preorderRangeLabel({ minFollowers, maxFollowers }: Pick<OrderPreorder, "minFollowers" | "maxFollowers">, audience = "seguidores"): string {
  if (maxFollowers === null) return minFollowers <= 0 ? `qualquer quantidade de ${audience}` : `${formatCount(minFollowers)} ${audience} ou mais`;
  if (minFollowers <= 0) return `até ${formatCount(maxFollowers)} ${audience}`;
  return `${formatCount(minFollowers)} a ${formatCount(maxFollowers)} ${audience}`;
}

export const preorderTitle = (preorder: Pick<OrderPreorder, "category" | "minFollowers" | "maxFollowers">) =>
  `${STOCK_CATEGORY_LABEL[preorder.category]} · ${preorderRangeLabel(preorder)}`;

/** Encomenda paga ainda esperando a conta chegar (não há o que entregar). */
export const isAwaitingStock = (order: { preorder: OrderPreorder | null; accountId: string | null; status: string; refundedAt: string | null }) =>
  order.preorder != null && order.accountId === null && order.status === "paid" && order.refundedAt === null;

/** Pago e pronto para entregar: fora o reembolsado (segue `paid` no banco) e a encomenda que ainda espera a conta. */
export const isAwaitingDelivery = (order: { preorder: OrderPreorder | null; accountId: string | null; status: string; refundedAt: string | null }) =>
  order.status === "paid" && order.refundedAt === null && !isAwaitingStock(order);

/** Passou do prazo garantido sem a conta chegar: o Jota combina dinheiro de volta ou crédito. */
export const isPreorderOverdue = (
  order: { preorder: OrderPreorder | null; accountId: string | null; status: string; refundedAt: string | null },
  now = Date.now(),
) => isAwaitingStock(order) && order.preorder?.deadlineAt != null && Date.parse(order.preorder.deadlineAt) <= now;

/** Cada faixa ativa da tabela de preços vai do mínimo dela até o mínimo da próxima faixa ativa do mesmo tipo. */
export function preorderTiersOf(rules: readonly AccountPricingRule[]): Omit<PreorderTier, "openSlots">[] {
  const active = rules.filter((rule) => rule.active).sort((a, b) => a.category.localeCompare(b.category) || a.minFollowers - b.minFollowers);
  return active.map((rule, index) => {
    const next = active[index + 1];
    return {
      category: rule.category,
      platform: rule.platform,
      minFollowers: rule.minFollowers,
      maxFollowers: next && next.category === rule.category ? next.minFollowers : null,
      price: rule.price,
    };
  });
}

/** Mesma regra de `account_fits_preorder` no banco: mesmo tipo e seguidores dentro da faixa. */
export function accountFitsTier(account: Account, tier: Pick<OrderPreorder, "category" | "minFollowers" | "maxFollowers">): boolean {
  return (
    stockCategoryOf(account) === tier.category &&
    account.followers >= tier.minFollowers &&
    (tier.maxFollowers === null || account.followers < tier.maxFollowers)
  );
}

const DEADLINE_FORMAT = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/** "09/01": o dia em que o prazo da encomenda acaba, no horário de Brasília. */
export const formatPreorderDeadline = (deadlineAt: string) => DEADLINE_FORMAT.format(new Date(deadlineAt));
