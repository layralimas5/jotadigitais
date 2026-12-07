import { useCallback, useMemo, useRef, useState } from "react";
import { DEFAULT_PAGE_SIZE, clampPage, isPageSize, pageCountOf, pageOfIndex, type PageSize } from "./pagination";

const storageKeyOf = (list: string) => `jota:page-size:${list}`;

function readPageSize(list: string): PageSize {
  try {
    const stored = Number(window.localStorage.getItem(storageKeyOf(list)));
    return isPageSize(stored) ? stored : DEFAULT_PAGE_SIZE;
  } catch {
    return DEFAULT_PAGE_SIZE;
  }
}

function storePageSize(list: string, size: PageSize): void {
  try {
    window.localStorage.setItem(storageKeyOf(list), String(size));
  } catch (error) {
    console.error("Não foi possível guardar quantos itens mostrar por página", error);
  }
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface PaginationOptions {
  /** Nome da lista, para lembrar neste aparelho quantos itens mostrar por página. */
  list: string;
  /** Muda quando a busca ou um filtro muda: a lista volta para a primeira página. */
  resetKey: string;
}

/**
 * Fatia uma lista já filtrada em páginas. Recarregar os dados (ex.: depois de mudar um status)
 * mantém a página; mudar busca ou filtro volta para a primeira.
 */
export function usePagination<T>(items: readonly T[], { list, resetKey }: PaginationOptions) {
  const [pageSize, setPageSizeState] = useState<PageSize>(() => readPageSize(list));
  const [requestedPage, setRequestedPage] = useState(1);
  const [lastResetKey, setLastResetKey] = useState(resetKey);
  const anchorRef = useRef<HTMLDivElement>(null);

  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey);
    setRequestedPage(1);
  }

  const total = items.length;
  const pageCount = pageCountOf(total, pageSize);
  const page = clampPage(requestedPage, pageCount);
  const firstIndex = (page - 1) * pageSize;

  const pageItems = useMemo(() => items.slice(firstIndex, firstIndex + pageSize), [items, firstIndex, pageSize]);

  const scrollToList = useCallback(() => {
    anchorRef.current?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, []);

  const goTo = useCallback(
    (next: number) => {
      setRequestedPage(clampPage(next, pageCount));
      scrollToList();
    },
    [pageCount, scrollToList],
  );

  /** Troca o tamanho mantendo na tela o primeiro item que estava aparecendo. */
  const setPageSize = useCallback(
    (size: PageSize) => {
      setPageSizeState(size);
      setRequestedPage(pageOfIndex(firstIndex, size));
      storePageSize(list, size);
    },
    [firstIndex, list],
  );

  /** Abre a página onde está o item da posição `index`, sem rolar a tela (ex.: o chamado recém-aberto). */
  const showItemAt = useCallback((index: number) => setRequestedPage(pageOfIndex(index, pageSize)), [pageSize]);

  return {
    pageItems,
    page,
    pageCount,
    pageSize,
    total,
    from: total === 0 ? 0 : firstIndex + 1,
    to: Math.min(firstIndex + pageSize, total),
    goTo,
    setPageSize,
    showItemAt,
    anchorRef,
  };
}

/** O que os controles do rodapé precisam: sem os itens nem a âncora da lista. */
export type PaginationState = Omit<ReturnType<typeof usePagination>, "pageItems" | "anchorRef" | "showItemAt">;
