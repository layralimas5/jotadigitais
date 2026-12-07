import { CircleDollarSign, Rocket, ShoppingBag, UserRound, type LucideIcon } from "lucide-react";
import { PLATFORM_LABEL } from "@/domain/platform";
import type { SiteContent } from "@/domain/site-content";
import { STOCK_CATEGORIES, type StockCategory } from "@/domain/stock";
import { isStockAlertCategory } from "@/domain/stock-alert";

/** Campo da aba Site com o texto do card. Os tipos de TikTok usam os mesmos textos do guia "O que é cada tipo". */
type CategoryTextField = keyof Pick<
  SiteContent["catalogPage"],
  "guideFull" | "guidePilot" | "guideMonetized" | "guideNone" | "instagramText" | "youtubeText" | "facebookText"
>;

interface CategoryView {
  label: string;
  /** Ícone dos tipos de TikTok; nas outras redes o card mostra o símbolo da rede. */
  icon: LucideIcon | null;
  textField: CategoryTextField;
}

export const CATEGORY_VIEW: Record<StockCategory, CategoryView> = {
  shop_full: { label: "TikTok Shop ativo", icon: ShoppingBag, textField: "guideFull" },
  shop_pilot: { label: "TikTok Shop piloto", icon: Rocket, textField: "guidePilot" },
  tiktok_monetized: { label: "TikTok monetizado", icon: CircleDollarSign, textField: "guideMonetized" },
  tiktok: { label: "TikTok sem Shop", icon: UserRound, textField: "guideNone" },
  instagram: { label: PLATFORM_LABEL.instagram, icon: null, textField: "instagramText" },
  youtube: { label: PLATFORM_LABEL.youtube, icon: null, textField: "youtubeText" },
  facebook: { label: PLATFORM_LABEL.facebook, icon: null, textField: "facebookText" },
};

/**
 * Tipos que ganham card: os que a loja vende (os da lista de espera, mesmo esgotados, para o cliente saber que voltam)
 * e o Facebook só quando tem conta, porque a loja não compra mais. Tipo tirado da vitrine pelo Jota não aparece.
 */
export function shownCategories(hidden: readonly StockCategory[], available: Readonly<Record<StockCategory, number>> | null): StockCategory[] {
  return STOCK_CATEGORIES.filter(
    (category) => !hidden.includes(category) && (isStockAlertCategory(category) || (available?.[category] ?? 0) > 0),
  );
}
