import type { CatalogCard } from "@/domain/site-content";
import { STOCK_CATEGORIES, platformOfStockCategory, type StockCategory } from "@/domain/stock";

/** Parâmetro da vitrine que mostra Instagram, YouTube e TikTok nessa ordem (selo do topo da home). */
export const OTHER_NETWORKS_PARAM = "redes";
export const OTHER_NETWORKS_VALUE = "outras";

export const OTHER_NETWORKS_CATALOG_PATH = `/contas?${OTHER_NETWORKS_PARAM}=${OTHER_NETWORKS_VALUE}`;

/** Rede escolhida (`/contas?rede=instagram`). */
export const PLATFORM_PARAM = "rede";
/** Recorte vindo do quadro da página da conta (`/contas?tipo=tiktok-shop`), ver domain/account-kind. */
export const KIND_PARAM = "tipo";
/**
 * Tipo de TikTok escolhido nos cards da vitrine (`/contas?rede=tiktok&categoria=shop-piloto`).
 * Nas outras redes o tipo é a própria rede, então o parâmetro de rede já basta.
 */
export const CATEGORY_PARAM = "categoria";

const TIKTOK_CATEGORY_SLUG = {
  shop_full: "shop-ativo",
  shop_pilot: "shop-piloto",
  tiktok_monetized: "monetizada",
  tiktok: "sem-shop",
} as const satisfies Partial<Record<StockCategory, string>>;

type TikTokCategory = keyof typeof TIKTOK_CATEGORY_SLUG;

const isTikTokCategory = (category: StockCategory): category is TikTokCategory => category in TIKTOK_CATEGORY_SLUG;

/** Valor do parâmetro `categoria` para o tipo; nulo nas outras redes. */
export const categorySlugOf = (category: StockCategory): string | null =>
  isTikTokCategory(category) ? TIKTOK_CATEGORY_SLUG[category] : null;

export const categoryOfSlug = (slug: string | null): StockCategory | undefined =>
  slug === null ? undefined : STOCK_CATEGORIES.find((category) => categorySlugOf(category) === slug);

/**
 * Busca da vitrine com o card escolhido: troca só rede, tipo de TikTok e recorte; país, seguidores e ordem continuam.
 * "all" tira esses três e mostra todas as contas.
 */
export function catalogSearchFor(current: URLSearchParams, card: CatalogCard): string {
  const next = new URLSearchParams(current);
  for (const key of [PLATFORM_PARAM, CATEGORY_PARAM, KIND_PARAM]) next.delete(key);
  if (card !== "all") {
    next.set(PLATFORM_PARAM, platformOfStockCategory(card));
    const slug = categorySlugOf(card);
    if (slug) next.set(CATEGORY_PARAM, slug);
  }
  const search = next.toString();
  return search ? `?${search}` : "";
}
