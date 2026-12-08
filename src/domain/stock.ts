import { isMonetized, shopTierOf, type Account, type ShopTier } from "./account";
import type { Platform } from "./platform";

/**
 * Tipos de conta do estoque, na ordem da vitrine pedida pelo Jota: Shop ativo, Shop piloto, TikTok monetizado e depois
 * o resto. Cada conta cai em um tipo só, para a soma bater com o total.
 */
export const STOCK_CATEGORIES = ["shop_full", "shop_pilot", "tiktok_monetized", "tiktok", "instagram", "youtube", "facebook"] as const;

export type StockCategory = (typeof STOCK_CATEGORIES)[number];

export const STOCK_CATEGORY_LABEL: Record<StockCategory, string> = {
  shop_full: "Shop ativo",
  shop_pilot: "Shop piloto",
  tiktok_monetized: "TikTok monetizado",
  tiktok: "TikTok sem Shop",
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
};

/** Com essa quantidade disponível ou menos, o tipo aparece como "acabando" para o Jota repor. */
export const LOW_STOCK_THRESHOLD = 2;

/** O que decide o tipo: a rede e, no TikTok, a situação do Shop e a monetização. */
export interface StockCategoryTraits {
  platform: Platform;
  shop: ShopTier;
  monetized: boolean;
}

export function stockCategoryOfTraits({ platform, shop, monetized }: StockCategoryTraits): StockCategory {
  if (platform !== "tiktok") return platform;
  if (shop === "full") return "shop_full";
  if (shop === "pilot") return "shop_pilot";
  return monetized ? "tiktok_monetized" : "tiktok";
}

export function stockCategoryOf(account: Account): StockCategory {
  if (account.platform !== "tiktok") return account.platform;
  return stockCategoryOfTraits({ platform: account.platform, shop: shopTierOf(account), monetized: isMonetized(account) });
}

/** Rede de cada tipo: os quatro primeiros são do TikTok; os outros têm o nome da rede. */
export function platformOfStockCategory(category: StockCategory): Platform {
  switch (category) {
    case "shop_full":
    case "shop_pilot":
    case "tiktok_monetized":
    case "tiktok":
      return "tiktok";
    default:
      return category;
  }
}

/** Disponíveis de cada tipo agora, com zero nos tipos sem conta (os cards da vitrine mostram "Esgotado"). */
export function countAvailableByCategory(accounts: readonly Account[]): Record<StockCategory, number> {
  const counts = Object.fromEntries(STOCK_CATEGORIES.map((category) => [category, 0])) as Record<StockCategory, number>;
  for (const account of accounts) {
    if (account.status === "available") counts[stockCategoryOf(account)] += 1;
  }
  return counts;
}

export interface StockCount {
  category: StockCategory;
  available: number;
  low: boolean;
}

/**
 * Disponíveis por tipo. Só entram os tipos que a loja já trabalhou (alguma conta cadastrada, vendida ou não):
 * tipo que nunca teve conta não é estoque acabando.
 */
export function countStockByCategory(accounts: readonly Account[]): StockCount[] {
  const worked = new Set(accounts.map(stockCategoryOf));
  return STOCK_CATEGORIES.filter((category) => worked.has(category)).map((category) => {
    const available = accounts.filter((account) => account.status === "available" && stockCategoryOf(account) === category).length;
    return { category, available, low: available <= LOW_STOCK_THRESHOLD };
  });
}
