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
 * Ordem dos cards de tipo na vitrine (chamado "Muito seco a parte da vitrine": "Consigo mexer na ordem?"). Tipo que não
 * está na ordem salva, como um tipo novo, entra no fim, na ordem padrão.
 */
export const orderedCategories = (order: readonly StockCategory[]): StockCategory[] => [...new Set([...order, ...STOCK_CATEGORIES])];

/** Sobe (-1) ou desce (1) um tipo uma posição. Nas pontas, a ordem não muda. */
export function moveCategory(order: readonly StockCategory[], category: StockCategory, step: -1 | 1): StockCategory[] {
  const next = orderedCategories(order);
  const from = next.indexOf(category);
  const to = from + step;
  if (to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

/**
 * Tipos com card na vitrine: os que a loja vende (os da lista de espera), mesmo esgotados, para o cliente saber que
 * voltam; os outros (Facebook) só com conta disponível. Os que o Jota tirou da vitrine ficam em unavailableCategories.
 * Sem a contagem (carregando ou com erro), só os que a loja vende.
 */
export function storefrontCategories(
  hidden: readonly StockCategory[],
  available: Readonly<Record<StockCategory, number>> | null,
  order: readonly StockCategory[] = STOCK_CATEGORIES,
): StockCategory[] {
  return orderedCategories(order).filter(
    (category) => !hidden.includes(category) && (isStockAlertCategory(category) || (available?.[category] ?? 0) > 0),
  );
}

/**
 * Tipos que a loja vende e o Jota tirou da vitrine: o card continua, como "Indisponível no momento" e sem abrir a lista.
 * As contas deles seguem fora do site.
 */
export const unavailableCategories = (hidden: readonly StockCategory[], order: readonly StockCategory[] = STOCK_CATEGORIES): StockCategory[] =>
  orderedCategories(order).filter((category) => hidden.includes(category) && isStockAlertCategory(category));
