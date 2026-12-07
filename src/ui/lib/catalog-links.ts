import { STOCK_CATEGORIES, type StockCategory } from "@/domain/stock";

/** Parâmetro da vitrine que mostra Instagram, YouTube e TikTok nessa ordem (selo do topo da home). */
export const OTHER_NETWORKS_PARAM = "redes";
export const OTHER_NETWORKS_VALUE = "outras";

export const OTHER_NETWORKS_CATALOG_PATH = `/contas?${OTHER_NETWORKS_PARAM}=${OTHER_NETWORKS_VALUE}`;

/**
 * Tipo de TikTok escolhido nos cards da vitrine (`/contas?rede=tiktok&categoria=shop-piloto`).
 * Nas outras redes o tipo é a própria rede, então o filtro de rede já basta.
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
