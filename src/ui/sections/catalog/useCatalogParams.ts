import { useSearchParams } from "react-router-dom";
import type { AccountSort } from "@/application/ports";
import { isAccountKind, type AccountKind } from "@/domain/account-kind";
import { COUNTRY_CODE_PATTERN } from "@/domain/country";
import { isPlatform, type Platform } from "@/domain/platform";
import type { CatalogCard } from "@/domain/site-content";
import { platformOfStockCategory, type StockCategory } from "@/domain/stock";
import {
  CATEGORY_PARAM,
  KIND_PARAM,
  OTHER_NETWORKS_PARAM,
  OTHER_NETWORKS_VALUE,
  PLATFORM_PARAM,
  catalogSearchFor,
  categoryOfSlug,
} from "@/ui/lib/catalog-links";

export const FOLLOWER_RANGES = {
  todas: { label: "Todas", min: undefined, max: undefined },
  "ate-2mil": { label: "Até 2 mil", min: undefined, max: 2000 },
  "2mil-10mil": { label: "2 a 10 mil", min: 2000, max: 10_000 },
  "10mil-50mil": { label: "10 a 50 mil", min: 10_000, max: 50_000 },
  "50mil-mais": { label: "50 mil ou mais", min: 50_000, max: undefined },
} as const satisfies Record<string, { label: string; min: number | undefined; max: number | undefined }>;

export type RangeKey = keyof typeof FOLLOWER_RANGES;

export const SORT_OPTIONS: Record<AccountSort, string> = {
  featured: "Destaques",
  recent: "Mais recentes",
  "price-asc": "Menor preço",
  "followers-desc": "Mais seguidores",
};

const isRange = (value: string | null): value is RangeKey => value !== null && value in FOLLOWER_RANGES;

const isSort = (value: string | null): value is AccountSort => value !== null && value in SORT_OPTIONS;

/** Tipo de TikTok do link, se combinar com a rede escolhida (link montado à mão pode trazer os dois brigando). */
function categoryOf(slug: string | null, platform: Platform | undefined): StockCategory | undefined {
  const category = categoryOfSlug(slug);
  return category && (!platform || platformOfStockCategory(category) === platform) ? category : undefined;
}

/** Filtros da vitrine guardados no endereço, para o link copiado abrir a mesma lista. */
export function useCatalogParams() {
  const [params, setParams] = useSearchParams();
  const platformParam = params.get(PLATFORM_PARAM);
  const rangeParam = params.get("seguidores");
  const sortParam = params.get("ordem");
  const countryParam = params.get("pais")?.toUpperCase();
  const country = countryParam && COUNTRY_CODE_PATTERN.test(countryParam) ? countryParam : undefined;
  const chosenPlatform = isPlatform(platformParam) ? platformParam : undefined;
  const category = categoryOf(params.get(CATEGORY_PARAM), chosenPlatform);
  // Só o tipo de TikTok no link (sem a rede): o filtro de TikTok aparece marcado do mesmo jeito.
  const platform = chosenPlatform ?? (category ? platformOfStockCategory(category) : undefined);
  const range: RangeKey = isRange(rangeParam) ? rangeParam : "todas";
  const sort: AccountSort = isSort(sortParam) ? sortParam : "featured";
  const otherNetworksFirst = params.get(OTHER_NETWORKS_PARAM) === OTHER_NETWORKS_VALUE;
  const kindParam = params.get(KIND_PARAM);
  const kind: AccountKind | undefined = isAccountKind(kindParam) ? kindParam : undefined;

  const update = (key: string, value: string | undefined) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key === PLATFORM_PARAM) {
          next.delete(KIND_PARAM);
          next.delete(CATEGORY_PARAM);
        }
        return next;
      },
      { replace: true },
    );
  };

  return {
    platform,
    country,
    range,
    sort,
    kind,
    category,
    otherNetworksFirst,
    update,
    reset: () => setParams({}, { replace: true }),
    /** Endereço (só a busca) da lista com o card escolhido. */
    searchFor: (card: CatalogCard) => catalogSearchFor(params, card),
  };
}

export type CatalogParams = ReturnType<typeof useCatalogParams>;

/**
 * Card marcado na vitrine: o tipo de TikTok escolhido, a rede (nas outras redes o tipo é a própria rede) ou "all" sem
 * filtro de tipo. Nulo quando a lista mostra uma fatia que nenhum card representa (o TikTok inteiro, ou o recorte que
 * veio da página da conta).
 */
export function selectedCardOf({ category, platform, kind }: Pick<CatalogParams, "category" | "platform" | "kind">): CatalogCard | null {
  if (kind) return null;
  if (category) return category;
  if (!platform) return "all";
  return platform === "tiktok" ? null : platform;
}
