import { useCallback, useMemo, useState } from "react";
import { container } from "@/app/container";
import type { AccountFilter } from "@/application/ports";
import type { CheckoutData } from "@/application/schemas";
import {
  getAccount,
  getCartAccounts,
  getOrder,
  listAccounts,
  listPublicPraise,
  listStockCountries,
  listPreorderOptions,
  listTestimonials,
  placeOrder,
  placePreorder,
  type PlacedOrder,
} from "@/application/use-cases";
import type { PreorderTier } from "@/domain/preorder";
import { isShownInStorefront } from "@/domain/storefront";
import { useStorefrontVisibility } from "@/ui/components/stock-alert/StorefrontClosed";
import { attachStoredAffiliateClick } from "./useAffiliateRef";
import { useAsync } from "./useAsync";

const { store } = container;

/** Contas da vitrine, sem os tipos de estoque que o Jota tirou do site. */
export function useAccounts(filter: AccountFilter) {
  const state = useAsync(() => listAccounts(store, filter), JSON.stringify(filter), { keepPrevious: true });
  const visibility = useStorefrontVisibility();
  const hiddenKey = `${visibility.closed}:${visibility.hiddenCategories.join(",")}`;
  // hiddenKey resume a visibilidade: o objeto muda a cada render, a chave só quando o Jota muda a vitrine.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (state.status === "success" ? { ...state, data: state.data.filter((account) => isShownInStorefront(visibility, account)) } : state), [state, hiddenKey]);
}

export function useAccount(slug: string) {
  return useAsync(() => getAccount(store, slug), slug);
}

/** Contas guardadas no carrinho, na ordem em que entraram. */
export function useCartAccounts(ids: readonly string[]) {
  return useAsync(() => getCartAccounts(store, ids), `cart:${ids.join(",")}`, { keepPrevious: true });
}

/** Países que têm conta na vitrine (filtro). */
export function useStockCountries() {
  return useAsync(() => listStockCountries(store), "stock-countries");
}

export function useTestimonials() {
  return useAsync(() => listTestimonials(store), "testimonials");
}

/** Elogios da ouvidoria que o Jota pôs no site. */
export function usePublicPraise() {
  return useAsync(() => listPublicPraise(store), "public-praise");
}

export function useOrder(code: string) {
  // Recarrega sem piscar: a página do pedido confere o pagamento de tempos em tempos.
  return useAsync(() => getOrder(store, code), code, { keepPrevious: true });
}

type PlaceOrderState = { status: "idle" } | { status: "submitting" } | { status: "error"; message: string };

/** Registra o pedido, liga o clique do afiliado guardado e mostra o erro em texto. */
function usePlacing<Args extends unknown[]>(place: (...args: Args) => Promise<PlacedOrder>) {
  const [state, setState] = useState<PlaceOrderState>({ status: "idle" });

  const submit = useCallback(
    async (...args: Args): Promise<PlacedOrder | null> => {
      setState({ status: "submitting" });
      try {
        const placed = await place(...args);
        await attachStoredAffiliateClick(placed.order.code);
        setState({ status: "idle" });
        return placed;
      } catch (error) {
        console.error(error);
        const message = error instanceof Error ? error.message : "Não foi possível concluir o pedido.";
        setState({ status: "error", message });
        return null;
      }
    },
    [place],
  );

  return { state, submit };
}

const placeStoreOrder = (accountIds: string[], data: CheckoutData) => placeOrder(store, accountIds, data);
const placeStorePreorder = (tier: PreorderTier, data: CheckoutData) => placePreorder(store, tier, data);

export function usePlaceOrder() {
  return usePlacing(placeStoreOrder);
}

export function usePlacePreorder() {
  return usePlacing(placeStorePreorder);
}

/** Faixas que aceitam encomenda agora; vazio com a encomenda desligada. */
export function usePreorderOptions() {
  return useAsync(() => listPreorderOptions(store), "preorder-options");
}
