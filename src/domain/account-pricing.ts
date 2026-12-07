import type { Cents } from "./money";
import type { Platform } from "./platform";
import { STOCK_CATEGORIES, type StockCategory } from "./stock";

/**
 * Uma faixa da tabela de preços do Jota: "Shop ativo a partir de 2 mil seguidores, R$ 520".
 * Desligada, a faixa continua na tabela mas não sugere preço.
 */
export interface AccountPricingRuleData {
  category: StockCategory;
  /** Seguidores (ou inscritos no YouTube) a partir dos quais a faixa vale. */
  minFollowers: number;
  price: Cents;
  active: boolean;
}

export interface AccountPricingRule extends AccountPricingRuleData {
  id: string;
  /** Rede do tipo, guardada junto para o banco conferir. */
  platform: Platform;
}

/** Mesmos limites das checagens de `account_pricing_rules` no banco. */
export const MAX_PRICING_MIN_FOLLOWERS = 1_000_000_000;
export const MIN_PRICING_PRICE: Cents = 100;
export const MAX_PRICING_PRICE: Cents = 100_000_000;

/** O que a ficha da conta sabe na hora de sugerir: o tipo e quantos seguidores ela tem. */
export interface PricingSubject {
  category: StockCategory;
  followers: number;
}

/**
 * A faixa que vale para a conta: entre as ligadas do mesmo tipo, a de maior mínimo que a conta alcança.
 * Nula quando nenhuma faixa ligada cobre a conta.
 */
export function matchPricingRule(rules: readonly AccountPricingRule[], subject: PricingSubject): AccountPricingRule | null {
  if (!Number.isFinite(subject.followers) || subject.followers < 0) return null;
  let best: AccountPricingRule | null = null;
  for (const rule of rules) {
    if (!rule.active || rule.category !== subject.category || rule.minFollowers > subject.followers) continue;
    if (!best || rule.minFollowers > best.minFollowers) best = rule;
  }
  return best;
}

/** Ordem da tela: tipos na ordem do estoque e, dentro de cada tipo, do menor para o maior mínimo. */
export function sortPricingRules<T extends AccountPricingRuleData>(rules: readonly T[]): T[] {
  const order = (category: StockCategory) => STOCK_CATEGORIES.indexOf(category);
  return [...rules].sort((a, b) => order(a.category) - order(b.category) || a.minFollowers - b.minFollowers);
}

/** Já existe outra faixa do mesmo tipo com o mesmo mínimo? O banco recusa a repetida. */
export function hasDuplicateTier(rules: readonly AccountPricingRule[], data: Pick<AccountPricingRuleData, "category" | "minFollowers">, ignoreId: string | null): boolean {
  return rules.some((rule) => rule.id !== ignoreId && rule.category === data.category && rule.minFollowers === data.minFollowers);
}

const compactFollowers = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

/** 1000 vira "1 mil"; 2500 vira "2,5 mil". */
export function formatFollowersTier(minFollowers: number): string {
  return compactFollowers.format(minFollowers);
}
