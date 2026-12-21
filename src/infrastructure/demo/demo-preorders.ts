import type { NewPreorder, PreorderService } from "@/application/ports";
import { effectiveStatus, isPurchasable } from "@/domain/account";
import { PreorderRejectedError } from "@/domain/errors";
import { RESERVATION_HOLD_MINUTES, generateOrderCode, type Order } from "@/domain/order";
import { planParts } from "@/domain/payment";
import { PREORDER_SLOTS_PER_CATEGORY, accountFitsTier, preorderTiersOf, sameTier, type PreorderTier } from "@/domain/preorder";
import { DEFAULT_STORE_FEATURES } from "@/domain/store-features";
import type { StockCategory } from "@/domain/stock";
import { SEED_RULES } from "./demo-account-pricing";
import { newId, simulateLatency, type DemoDatabase, type DemoState } from "./demo-database";

const MINUTE_MS = 60_000;

const isOpenPreorder = (order: Order, now: number) =>
  order.preorder !== null &&
  order.preorder !== undefined &&
  order.accountId === null &&
  order.refundedAt === null &&
  (order.status === "paid" || (order.status === "awaiting_payment" && Date.parse(order.expiresAt) > now));

/** Espelha `preorder_options` do banco: faixas sem conta livre no estoque, com as vagas do tipo. */
function optionsOf(state: DemoState, now: number): PreorderTier[] {
  if (!{ ...DEFAULT_STORE_FEATURES, ...state.storeFeatures }.preorders) return [];
  const free = state.accounts.filter((account) => isPurchasable({ status: effectiveStatus(account.status, account.reservedUntil) }));
  const taken = (category: StockCategory) =>
    state.orders.filter((order) => isOpenPreorder(order, now) && order.preorder?.category === category).length;
  return preorderTiersOf(state.pricingRules ?? SEED_RULES)
    .filter((tier) => !free.some((account) => accountFitsTier(account, tier)))
    .map((tier) => ({ ...tier, openSlots: Math.max(PREORDER_SLOTS_PER_CATEGORY - taken(tier.category), 0) }));
}

/** Modo demonstração: mesma regra do banco, sem a fila automática (o painel demo entrega à mão). */
export class DemoPreorderService implements PreorderService {
  constructor(private readonly db: DemoDatabase) {}

  async listOptions(): Promise<PreorderTier[]> {
    return optionsOf(this.db.read(), Date.now());
  }

  async place(input: NewPreorder): Promise<Order> {
    await simulateLatency();
    return this.db.write((state) => {
      const now = Date.now();
      if (!{ ...DEFAULT_STORE_FEATURES, ...state.storeFeatures }.preorders) throw new PreorderRejectedError("disabled");
      const tier = optionsOf(state, now).find((option) => sameTier(option, input.tier));
      if (!tier) {
        const exists = preorderTiersOf(state.pricingRules ?? SEED_RULES).some((option) => sameTier(option, input.tier));
        throw new PreorderRejectedError(exists ? "in_stock" : "tier_not_found");
      }
      if (tier.openSlots <= 0) throw new PreorderRejectedError("full");

      const order: Order = {
        code: generateOrderCode(),
        accountId: null,
        accountHandle: "Encomenda",
        accountName: "Encomenda",
        accountPlatform: tier.platform,
        customer: input.customer,
        paymentMethod: input.paymentMethod,
        total: tier.price,
        couponCode: null,
        discount: 0,
        loyaltyCredit: 0,
        status: "awaiting_payment",
        expiresAt: new Date(now + RESERVATION_HOLD_MINUTES * MINUTE_MS).toISOString(),
        createdAt: new Date(now).toISOString(),
        deliveredAt: null,
        refundedAt: null,
        refundAmount: null,
        refundNote: null,
        refundCreditCode: null,
        bannedAt: null,
        bannedAccountHandle: null,
        banResolution: null,
        banNote: null,
        payments: planParts(input.paymentMethod, tier.price, input.firstPartCents).map((part, position) => ({
          id: newId("pay"),
          position: position + 1,
          method: part.method,
          amount: part.amount,
          status: "pending",
          checkoutUrl: null,
          paidAt: null,
          requestedInstallments: null,
          card: null,
          pixCode: null,
          pix: null,
        })),
        cartCode: null,
        cartItems: [],
        preorder: { category: tier.category, minFollowers: tier.minFollowers, maxFollowers: tier.maxFollowers, deadlineAt: null, assignedAt: null },
      };
      state.orders.push(order);
      return order;
    });
  }
}
