import type { Account } from "./account";
import type { Expense } from "./finance";
import type { Cents } from "./money";
import { commissionOf, type Partner } from "./partner";
import { STOCK_CATEGORIES, stockCategoryOf, type StockCategory } from "./stock";

/** Quanto entra se tudo o que ainda não foi vendido sair pelo preço de hoje, e quanto sobra para a loja. */
export interface StockProfit {
  accounts: number;
  /** Soma dos preços das contas não vendidas. */
  revenue: Cents;
  /** Gastos lançados ligados a essas contas (compra, impulsionamento...). */
  cost: Cents;
  /** Parte dos parceiros nas contas que eles forneceram. */
  partnerShare: Cents;
  profit: Cents;
  /** Contas sem nenhum gasto ligado: o lucro delas conta o preço cheio. */
  withoutCost: number;
}

export interface CategoryProfit extends StockProfit {
  category: StockCategory;
}

export interface StockProfitReport {
  categories: CategoryProfit[];
  total: StockProfit;
}

const EMPTY_PROFIT: StockProfit = { accounts: 0, revenue: 0, cost: 0, partnerShare: 0, profit: 0, withoutCost: 0 };

function costByAccount(expenses: readonly Expense[]): Map<string, Cents> {
  const costs = new Map<string, Cents>();
  for (const expense of expenses) {
    if (expense.accountId) costs.set(expense.accountId, (costs.get(expense.accountId) ?? 0) + expense.amount);
  }
  return costs;
}

function addProfit(sum: StockProfit, item: StockProfit): StockProfit {
  return {
    accounts: sum.accounts + item.accounts,
    revenue: sum.revenue + item.revenue,
    cost: sum.cost + item.cost,
    partnerShare: sum.partnerShare + item.partnerShare,
    profit: sum.profit + item.profit,
    withoutCost: sum.withoutCost + item.withoutCost,
  };
}

/**
 * Lucro previsto do estoque por tipo de conta (Shop ativo, Shop piloto, TikTok monetizado...): preço de cada conta
 * ainda não vendida, menos os gastos ligados a ela e a parte do parceiro que a forneceu. Comissão de afiliado não
 * entra: só existe quando a venda vem pelo link dele.
 */
export function stockProfitReport(accounts: readonly Account[], expenses: readonly Expense[], partners: readonly Partner[]): StockProfitReport {
  const costs = costByAccount(expenses);
  const partnerPercent = new Map(partners.map((partner) => [partner.id, partner.commissionPercent]));
  const byCategory = new Map<StockCategory, StockProfit>();

  for (const account of accounts) {
    if (account.status === "sold") continue;
    const cost = costs.get(account.id) ?? 0;
    const percent = account.partnerId ? (partnerPercent.get(account.partnerId) ?? 0) : 0;
    const partnerShare = commissionOf(account.price, percent);
    const item: StockProfit = {
      accounts: 1,
      revenue: account.price,
      cost,
      partnerShare,
      profit: account.price - cost - partnerShare,
      withoutCost: cost === 0 ? 1 : 0,
    };
    const category = stockCategoryOf(account);
    byCategory.set(category, addProfit(byCategory.get(category) ?? EMPTY_PROFIT, item));
  }

  const categories = STOCK_CATEGORIES.flatMap((category) => {
    const profit = byCategory.get(category);
    return profit ? [{ category, ...profit }] : [];
  });
  return { categories, total: categories.reduce<StockProfit>(addProfit, EMPTY_PROFIT) };
}
