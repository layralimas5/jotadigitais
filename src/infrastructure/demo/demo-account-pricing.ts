import type { AdminAccountPricingRepository } from "@/application/ports";
import type { AccountPricingRule, AccountPricingRuleData } from "@/domain/account-pricing";
import { PricingTierTakenError } from "@/domain/errors";
import { platformOfStockCategory } from "@/domain/stock";
import { newId, simulateLatency, type DemoDatabase } from "./demo-database";

/** Exemplo do pedido do Jota: "1k Shop piloto 420, 2k Shop ativo 520". */
export const SEED_RULES: readonly AccountPricingRule[] = [
  { id: "prc_seed_pilot_1k", platform: "tiktok", category: "shop_pilot", minFollowers: 1000, price: 42_000, active: true },
  { id: "prc_seed_full_2k", platform: "tiktok", category: "shop_full", minFollowers: 2000, price: 52_000, active: true },
];

/** Mesma regra da tabela `account_pricing_rules`: uma faixa por tipo e mínimo de seguidores. */
export class DemoAccountPricingRepository implements AdminAccountPricingRepository {
  constructor(private readonly db: DemoDatabase) {}

  async listAll(): Promise<AccountPricingRule[]> {
    return [...(this.db.read().pricingRules ?? SEED_RULES)];
  }

  async create(data: AccountPricingRuleData): Promise<AccountPricingRule> {
    await simulateLatency();
    const rule: AccountPricingRule = { ...data, id: newId("prc"), platform: platformOfStockCategory(data.category) };
    this.db.write((state) => {
      const rules = (state.pricingRules ??= [...SEED_RULES]);
      if (rules.some((item) => item.category === rule.category && item.minFollowers === rule.minFollowers)) throw new PricingTierTakenError();
      rules.push(rule);
    });
    return rule;
  }

  async update(id: string, data: AccountPricingRuleData): Promise<AccountPricingRule> {
    await simulateLatency();
    const rule: AccountPricingRule = { ...data, id, platform: platformOfStockCategory(data.category) };
    this.db.write((state) => {
      const rules = (state.pricingRules ??= [...SEED_RULES]);
      if (rules.some((item) => item.id !== id && item.category === rule.category && item.minFollowers === rule.minFollowers)) throw new PricingTierTakenError();
      state.pricingRules = rules.map((item) => (item.id === id ? rule : item));
    });
    return rule;
  }

  async remove(id: string): Promise<void> {
    await simulateLatency();
    this.db.write((state) => {
      state.pricingRules = (state.pricingRules ?? SEED_RULES).filter((item) => item.id !== id);
    });
  }
}
