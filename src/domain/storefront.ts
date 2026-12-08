import type { Account } from "./account";
import { STOCK_CATEGORIES, stockCategoryOf, type StockCategory } from "./stock";
import { isStockAlertCategory } from "./stock-alert";

/** O que o Jota tirou da vitrine: tudo (entre uma remessa e outra) ou só alguns tipos de estoque. */
export interface StorefrontVisibility {
  closed: boolean;
  hiddenCategories: readonly StockCategory[];
}

/** Vitrine fechada de vez: desligada no botão geral ou com todos os tipos fora. */
export const isStorefrontClosed = (visibility: StorefrontVisibility): boolean =>
  visibility.closed || STOCK_CATEGORIES.every((category) => visibility.hiddenCategories.includes(category));

/** A conta aparece no site e pode ser comprada? */
export const isShownInStorefront = (visibility: StorefrontVisibility, account: Account): boolean =>
  !isStorefrontClosed(visibility) && !visibility.hiddenCategories.includes(stockCategoryOf(account));

/**
 * Tipos com card na vitrine: os que a loja vende (os da lista de espera), mesmo esgotados, para o cliente saber que
 * voltam; os outros (Facebook) só com conta disponível. Tipo que o Jota tirou da vitrine não aparece.
 * Sem a contagem (carregando ou com erro), só os que a loja vende.
 */
export function storefrontCategories(
  hidden: readonly StockCategory[],
  available: Readonly<Record<StockCategory, number>> | null,
): StockCategory[] {
  return STOCK_CATEGORIES.filter(
    (category) => !hidden.includes(category) && (isStockAlertCategory(category) || (available?.[category] ?? 0) > 0),
  );
}
