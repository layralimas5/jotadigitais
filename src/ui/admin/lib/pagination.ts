/** Quantos itens cabem numa página das listas do painel. O primeiro é o padrão. */
export const PAGE_SIZES = [10, 15, 20, 30, 50] as const;

export type PageSize = (typeof PAGE_SIZES)[number];

export const DEFAULT_PAGE_SIZE: PageSize = PAGE_SIZES[0];

/** Marca o "…" entre os números quando há páginas demais para mostrar todas. */
export type PageSlot = number | "gap-start" | "gap-end";

const MAX_SLOTS = 7;

export function isPageSize(value: number): value is PageSize {
  return (PAGE_SIZES as readonly number[]).includes(value);
}

export function pageCountOf(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampPage(page: number, pageCount: number): number {
  return Math.min(Math.max(1, page), pageCount);
}

/** Página onde o item da posição `index` (base 0) cai com o novo tamanho. */
export function pageOfIndex(index: number, pageSize: number): number {
  return Math.floor(index / pageSize) + 1;
}

/** Números a mostrar: sempre a primeira, a última e as vizinhas da atual. Ex.: 1 … 4 5 6 … 12. */
export function pageSlots(page: number, pageCount: number): PageSlot[] {
  if (pageCount <= MAX_SLOTS) return Array.from({ length: pageCount }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, "gap-end", pageCount];
  if (page >= pageCount - 3) return [1, "gap-start", ...Array.from({ length: 5 }, (_, index) => pageCount - 4 + index)];
  return [1, "gap-start", page - 1, page, page + 1, "gap-end", pageCount];
}
